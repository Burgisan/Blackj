'use strict';
const http = require('http');
const express = require('express');
const WebSocket = require('ws');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 10000);
const DATABASE_URL = process.env.DATABASE_URL;
const SESSION_SECRET = process.env.SESSION_SECRET;
if (!DATABASE_URL || !SESSION_SECRET) {
  console.error('Missing DATABASE_URL or SESSION_SECRET environment variable.');
  process.exit(1);
}
const pool = new Pool({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 5 });
const AD_CLIENT = process.env.ADSENSE_CLIENT || null, AD_TEST = process.env.ADSENSE_TEST === 'on';
const AD_CHIPS = 100, AD_DAILY = 20;
const app = express();
require('./legal')(app);
app.get('/ad-config', (_req, res) => res.json({client: AD_CLIENT, test: AD_TEST}));
app.get('/ads.txt', (_req, res) => AD_CLIENT ? res.type('text').send(`google.com, ${AD_CLIENT.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n`) : res.sendStatus(404));
async function adsFor(userId){
  const q=await pool.query('SELECT COUNT(*) AS n FROM bj_ad_rewards WHERE user_id=$1 AND created_at>$2',[userId,new Date(Date.now()-86400000)]);
  return {chips:AD_CHIPS,left:Math.max(0,AD_DAILY-Number(q.rows[0].n))};
}
app.use(express.json({ limit: '16kb' }));
// Keep the app shell and its small first-party assets in sync after deploys.
const freshAsset = { maxAge: 0, lastModified: false, etag: false, cacheControl: false };
app.get('/', (_req, res) => res.set('Cache-Control', 'no-store').sendFile(__dirname + '/index.html', freshAsset));
app.get('/online-table.js', (_req, res) => res.set('Cache-Control', 'no-store').sendFile(__dirname + '/online-table.js', freshAsset));
app.get('/favicon.svg', (_req, res) => res.type('image/svg+xml').set('Cache-Control', 'no-store').sendFile(__dirname + '/favicon.svg', freshAsset));
app.get('/health', (_req, res) => res.json({ ok: true, service: 'blackJ online' }));

const adminSessions = new Map();
const adminAttempts = new Map();
const ADMIN_SESSION_MS = 8 *  60 * 60 * 1000;
function safeEqual(a,b){
  const x=Buffer.from(String(a)), y=Buffer.from(String(b));
  return x.length===y.length && crypto.timingSafeEqual(x,y);
}
function adminOnly(req,res,next){
  const token=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
  const session=adminSessions.get(token);
  if(!session||session.expiresAt<Date.now()){adminSessions.delete(token);return res.status(401).json({error:'Admin login required.'});}
  req.adminUsername=session.username;
  next();
}
async function adminAudit(actor,action,targetType,targetId,reason,details={}){
  await pool.query('INSERT INTO bj_admin_audit(actor,action,target_type,target_id,reason,details) VALUES($1,$2,$3,$4,$5,$6)',[actor,action,targetType,String(targetId),String(reason||''),details]);
}
app.get('/admin',(_req,res)=>res.set('Cache-Control','no-store').sendFile(__dirname+'/admin.html',freshAsset));
app.post('/api/admin/login',async(req,res)=>{
  const ip=String(req.ip||'unknown'), now=Date.now(), entry=adminAttempts.get(ip)||{count:0,until:0};
  if(entry.until>now)return res.status(429).json({error:'Too many attempts. Try again later.'});
  const username=String(req.body?.username||''), password=String(req.body?.password||'');
  const expectedUser=process.env.ADMIN_USERNAME, expectedPass=process.env.ADMIN_PASSWORD;
  if(!expectedUser||!expectedPass)return res.status(503).json({error:'Admin credentials are not configured on the server.'});
  if(!safeEqual(username.toLowerCase(),expectedUser.toLowerCase())||!safeEqual(password,expectedPass)){
    entry.count++;if(entry.count>=8){entry.count=0;entry.until=now+15*60*1000;}adminAttempts.set(ip,entry);
    return res.status(401).json({error:'Incorrect username or password.'});
  }
  adminAttempts.delete(ip);
  const token=crypto.randomBytes(32).toString('hex');adminSessions.set(token,{username,expiresAt:now+ADMIN_SESSION_MS});
  res.set('Cache-Control','no-store').json({token,expiresIn:ADMIN_SESSION_MS});
});
app.post('/api/admin/logout',adminOnly,(req,res)=>{
  const token=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'');adminSessions.delete(token);res.json({ok:true});
});
app.get('/api/admin/overview',adminOnly,async(_req,res)=>{
  const [users,tables,counts]=await Promise.all([
    pool.query('SELECT u.id,u.username,u.bankroll,u.wins,u.losses,u.pushes,u.net,u.created_at,EXISTS(SELECT 1 FROM bj_user_suspensions s WHERE s.user_id=u.id) AS suspended FROM bj_users u ORDER BY bankroll DESC,net DESC LIMIT 100'),
    Promise.resolve(tableList().map(t=>({...t,phase:rooms.get(t.code)?.phase||'unknown'}))),
    pool.query('SELECT COUNT(*)::int AS players,COALESCE(SUM(bankroll),0)::numeric(14,2) AS chips FROM bj_users')
  ]);
  res.json({players:users.rows.map(u=>({...u,id:String(u.id),bankroll:money(u.bankroll),net:money(u.net),wins:Number(u.wins),losses:Number(u.losses),pushes:Number(u.pushes)})),tables,counts:counts.rows[0]});
});
app.get('/api/admin/players',adminOnly,async(req,res)=>{
  const q=String(req.query.q||'').trim().slice(0,80);
  const result=await pool.query(`SELECT u.id,u.username,u.bankroll,u.wins,u.losses,u.pushes,u.net,u.created_at,EXISTS(SELECT 1 FROM bj_user_suspensions s WHERE s.user_id=u.id) AS suspended FROM bj_users u WHERE ($1='' OR u.username ILIKE $2 OR u.id::text=$1) ORDER BY u.bankroll DESC LIMIT 100`,[q,'%'+q+'%']);
  res.json({players:result.rows.map(u=>({...u,id:String(u.id),bankroll:money(u.bankroll),net:money(u.net),wins:Number(u.wins),losses:Number(u.losses),pushes:Number(u.pushes)}))});
});
app.get('/api/admin/audit',adminOnly,async(_req,res)=>{
  const q=await pool.query('SELECT id,actor,action,target_type,target_id,reason,details,created_at FROM bj_admin_audit ORDER BY id DESC LIMIT 100');res.json({entries:q.rows});
});
app.post('/api/admin/players/:id/adjust',adminOnly,async(req,res)=>{
  const id=String(req.params.id), amount=Number(req.body?.amount), reason=String(req.body?.reason||'').trim().slice(0,500);
  if(!/^\d+$/.test(id)||!Number.isFinite(amount)||Math.abs(amount)>100000000||!reason||reason.length>500)return res.status(400).json({error:'Enter a valid adjustment and a justification of up to 500 characters.'});
  const c=await pool.connect();try{await c.query('BEGIN');
    const before=await c.query('SELECT username,bankroll FROM bj_users WHERE id=$1 FOR UPDATE',[id]);
    if(!before.rows[0]){await c.query('ROLLBACK');return res.status(404).json({error:'Player not found.'});}
    const q=await c.query('UPDATE bj_users SET bankroll=bankroll+$1 WHERE id=$2 AND bankroll+$1>=0 RETURNING id,username,bankroll,wins,losses,pushes,net',[money(amount),id]);
    if(!q.rows[0]){await c.query('ROLLBACK');return res.status(400).json({error:'Adjustment would make bankroll negative.'});}
    await c.query('INSERT INTO bj_admin_audit(actor,action,target_type,target_id,reason,details) VALUES($1,$2,$3,$4,$5,$6)',[req.adminUsername,'bankroll_adjustment','player',id,reason,{username:q.rows[0].username,amount:money(amount),before:{bankroll:money(before.rows[0].bankroll)},after:{bankroll:money(q.rows[0].bankroll)}}]);
    await c.query('COMMIT');res.json({player:{...q.rows[0],id:String(q.rows[0].id),bankroll:money(q.rows[0].bankroll)}});
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
app.post('/api/admin/players/:id/reset',adminOnly,async(req,res)=>{
  const id=String(req.params.id),reason=String(req.body?.reason||'').trim().slice(0,500);
  if(!/^\d+$/.test(id)||!reason||reason.length>500)return res.status(400).json({error:'A justification of up to 500 characters is required.'});
  const c=await pool.connect();try{await c.query('BEGIN');
    const before=await c.query('SELECT username,wins,losses,pushes,net FROM bj_users WHERE id=$1 FOR UPDATE',[id]);
    if(!before.rows[0]){await c.query('ROLLBACK');return res.sendStatus(404);}
    await c.query('UPDATE bj_users SET wins=0,losses=0,pushes=0,net=0 WHERE id=$1',[id]);
    await c.query('INSERT INTO bj_admin_audit(actor,action,target_type,target_id,reason,details) VALUES($1,$2,$3,$4,$5,$6)',[req.adminUsername,'stats_reset','player',id,reason,{username:before.rows[0].username,before:{wins:Number(before.rows[0].wins),losses:Number(before.rows[0].losses),pushes:Number(before.rows[0].pushes),net:money(before.rows[0].net)},after:{wins:0,losses:0,pushes:0,net:0}}]);
    await c.query('COMMIT');res.json({ok:true});
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
app.post('/api/admin/players/:id/suspend',adminOnly,async(req,res)=>{
  const id=String(req.params.id),reason=String(req.body?.reason||'').trim().slice(0,500),suspended=req.body?.suspended===true;
  if(!/^\d+$/.test(id)||!reason||reason.length>500)return res.status(400).json({error:'A justification of up to 500 characters is required.'});
  const exists=await pool.query('SELECT u.username,EXISTS(SELECT 1 FROM bj_user_suspensions s WHERE s.user_id=u.id) AS suspended FROM bj_users u WHERE u.id=$1',[id]);if(!exists.rows[0])return res.sendStatus(404);
  if(Boolean(exists.rows[0].suspended)===suspended)return res.status(409).json({error:'The player already has that access status.'});
  if(suspended){await pool.query('INSERT INTO bj_user_suspensions(user_id,reason) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET reason=EXCLUDED.reason',[id,reason]);await pool.query('DELETE FROM bj_sessions WHERE user_id=$1',[id]);}
  else await pool.query('DELETE FROM bj_user_suspensions WHERE user_id=$1',[id]);
  if(suspended)for(const ws of wss?.clients||[])if(ws.user&&String(ws.user.id)===id)ws.close(4003,'Account suspended');
  await adminAudit(req.adminUsername,suspended?'player_suspended':'player_unsuspended','player',id,reason,{username:exists.rows[0].username,before:{suspended:Boolean(exists.rows[0].suspended)},after:{suspended}});res.json({ok:true,suspended});
});
app.post('/api/admin/tables/:code/end',adminOnly,async(req,res)=>{
  const code=String(req.params.code||'').toUpperCase(),reason=String(req.body?.reason||'').trim().slice(0,500),r=rooms.get(code);
  if(!r||!r.isPublic)return res.status(404).json({error:'Public table not found.'});
  if(!reason||reason.length>500)return res.status(400).json({error:'A justification of up to 500 characters is required.'});
  if(r.settling)return res.status(409).json({error:'This round is settling. Try again once settlement has finished.'});
  const players=[...r.players];destroy(r);
  for(const p of players)if(p.ws){p.ws.roomCode=null;send(p.ws,'adminEnded',{message:'This public table was ended by an administrator. The unfinished round was voided; no chips or stats were changed.'});}
  await adminAudit(req.adminUsername,'public_table_ended','table',code,reason,{players:players.map(p=>p.name),before:{phase:r.phase,playerCount:players.length},after:{status:'ended'},voidedRound:busyRound(r)});
  pushTables();res.json({ok:true});
});

const server = http.createServer(app);
const wss = new WebSocket.Server({ server, path: '/ws', maxPayload: 16 * 1024 });
const rooms = new Map();
const suits = ['♠','♥','♦','♣'];
const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const hash = s => crypto.createHmac('sha256', SESSION_SECRET).update(s).digest('hex');
const send = (ws, type, data={}) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type, ...data })); };
const money = n => Math.round((Number(n) || 0) * 100) / 100;
const cardValue = c => c.r === 'A' ? 11 : (['J','Q','K'].includes(c.r) ? 10 : Number(c.r));
function handTotal(cards) { let total=0, aces=0; for (const c of cards) { total += cardValue(c); if (c.r==='A') aces++; } while(total>21 && aces){total-=10;aces--;} return { total, soft: aces>0 }; }
const natural = h => h.cards.length===2 && handTotal(h.cards).total===21 && !h.split;
function shuffleCards(a) { for(let i=a.length-1;i>0;i--){const j=crypto.randomInt(i+1);[a[i],a[j]]=[a[j],a[i]];} return a; }
function shuffledShoe(decks=6) {
  const a=[]; for(let d=0;d<decks;d++) for(const s of suits) for(const r of ranks) a.push({r,s,id:`${d}:${s}:${r}`});
  return shuffleCards(a);
}
async function initDb(){
  await pool.query(`CREATE TABLE IF NOT EXISTS bj_users (
    id BIGSERIAL PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
    bankroll NUMERIC(14,2) NOT NULL DEFAULT 1000, wins BIGINT NOT NULL DEFAULT 0,
    losses BIGINT NOT NULL DEFAULT 0, pushes BIGINT NOT NULL DEFAULT 0,
    net NUMERIC(14,2) NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS bj_sessions (
    token_hash TEXT PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES bj_users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS bj_admin_audit (
    id BIGSERIAL PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, target_type TEXT NOT NULL,
    target_id TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS bj_user_suspensions (
    user_id BIGINT PRIMARY KEY REFERENCES bj_users(id) ON DELETE CASCADE,
    reason TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS bj_ad_rewards (
    tid TEXT PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES bj_users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await pool.query('DELETE FROM bj_sessions WHERE expires_at<NOW()');
  await pool.query('CREATE INDEX IF NOT EXISTS bj_users_leaderboard ON bj_users (bankroll DESC)');
  await pool.query('CREATE UNIQUE INDEX IF NOT EXISTS bj_users_username_ci ON bj_users (lower(username))');
}
async function issueSession(userId){
  const token=crypto.randomBytes(32).toString('hex');
  await pool.query('INSERT INTO bj_sessions(token_hash,user_id,expires_at) VALUES($1,$2,NOW()+INTERVAL \'30 days\')',[hash(token),userId]);
  return token;
}
async function getUser(token){
  if(typeof token!=='string'||token.length<40||token.length>100)return null;
  const q=await pool.query(`SELECT u.id,u.username,u.bankroll,u.wins,u.losses,u.pushes,u.net
    FROM bj_sessions s JOIN bj_users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>NOW()`,[hash(token)]);
  return q.rows[0]||null;
}
function profile(u){return {id:String(u.id),username:u.username,bankroll:money(u.bankroll),wins:Number(u.wins),losses:Number(u.losses),pushes:Number(u.pushes),net:money(u.net)};}
function randomCode(){let s='';for(let i=0;i<5;i++)s+='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[crypto.randomInt(0, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'.length)];return s;}
function roomFor(ws){return ws.roomCode?rooms.get(ws.roomCode):null;}
function playerFor(room,ws){return room?.players.find(p=>p.userId===String(ws.user.id));}
function publicRoom(room,viewerId){
  return {code:room.code,isPublic:room.isPublic,turnMs:room.turnEnds?Math.max(0,room.turnEnds-Date.now()):0,dealMs:room.dealAt?Math.max(0,room.dealAt-Date.now()):0,hostId:room.hostId,phase:room.phase,players:room.players.map(p=>({userId:p.userId,name:p.name,bankroll:p.bankroll,bet:p.bet,nextBet:p.nextBet??null,last:p.last||null,sitting:!!p.sitting,online:!!p.ws,ready:p.bet>0,
    hands:p.hands.map(h=>({bet:h.bet,cards:h.cards,total:handTotal(h.cards).total,soft:handTotal(h.cards).soft,done:!!h.done,busted:handTotal(h.cards).total>21,result:h.result||null}))})),
    dealer:room.dealer.map((c,i)=>room.holeHidden&&i===1?{hidden:true}:c),dealerTotal:room.holeHidden&&room.dealer.length>1?cardValue(room.dealer[0]):handTotal(room.dealer).total,
    currentUserId:room.currentPlayerId,currentHand:room.handIndex,host:room.hostId===viewerId,note:room.note||''};
}
const TURN_MS=10000, DEAL_MS=500, BET_MS=10000;
const busyRound=r=>r.phase==='play'||r.phase==='dealer';
function tableList(){return [...rooms.values()].filter(r=>r.isPublic).map(r=>({code:r.code,players:r.players.map(p=>p.name),playing:busyRound(r)}));}
function pushTables(){const tables=tableList();for(const ws of wss.clients)if(ws.user&&!ws.roomCode)send(ws,'tables',{tables});}
// Turn timer (all tables) and automatic deal (public tables).
function schedule(r){
  const turn=r.phase==='play'&&r.currentPlayerId?`${r.currentPlayerId}:${r.handIndex}:${current(r)?.hands[r.handIndex]?.cards.length}:${current(r)?.hands.length}`:'';
  if(turn!==r.turnKey){clearTimeout(r.turnTimer);r.turnKey=turn;r.turnEnds=0;
    if(turn){r.turnEnds=Date.now()+TURN_MS;r.turnTimer=setTimeout(()=>{const p=current(r);if(p&&r.phase==='play'){try{playerAction(r,p,'stand');}catch(e){console.error(e);}}},TURN_MS);}}
  const ready=!busyRound(r)&&r.players.filter(p=>p.ws&&p.bet>0&&p.bet<=p.bankroll).length>=2;
  if(!ready){clearTimeout(r.dealTimer);r.dealAt=0;}
  else{
    // Deal at once when everyone has bet or sat out; otherwise give the others BET_MS.
    const baseWait=r.players.some(p=>p.ws&&!p.bet&&!p.sitting&&p.bankroll>=1)?BET_MS:DEAL_MS;
    // Keep settled results visible for 2 seconds: the usual 500ms deal pause plus 1.5s to read the outcome.
    const wait=r.settledAt?Math.max(baseWait,2000-(Date.now()-r.settledAt)):baseWait;
    if(!r.dealAt||r.dealWait!==wait){clearTimeout(r.dealTimer);r.dealWait=wait;r.dealAt=Date.now()+wait;r.dealTimer=setTimeout(()=>{r.dealAt=0;try{startRound(r);}catch(e){r.note=e.message;broadcast(r);}},wait);}
  }
}
function destroy(r){clearTimeout(r.turnTimer);clearTimeout(r.dealTimer);for(const p of r.players)clearTimeout(p.reconnectTimer);rooms.delete(r.code);}
function broadcast(room){if(rooms.get(room.code)!==room)return;schedule(room);for(const p of room.players) if(p.ws) send(p.ws,'room',{room:publicRoom(room,p.userId)});pushTables();}
function prune(r){r.players=r.players.filter(p=>p.ws||p.reconnectTimer);if(!r.players.length){destroy(r);pushTables();return;}if(!r.players.some(p=>p.userId===r.hostId))r.hostId=r.players.find(p=>p.ws)?.userId||r.players[0].userId;}
function seatedElsewhere(uid,code){return [...rooms.values()].some(r=>r.code!==code&&r.players.some(p=>p.userId===uid));}
function sendError(ws,message){send(ws,'error',{message});}
function getRoom(ws){const r=roomFor(ws);if(!r||!playerFor(r,ws)){sendError(ws,'You are no longer in that room.');return null;}return r;}
function current(r){return r.players.find(p=>p.userId===r.currentPlayerId);}
function nextTurn(r){
  while(r.turnIndex<r.turnOrder.length){
    const uid=r.turnOrder[r.turnIndex],p=r.players.find(x=>x.userId===uid);
    if(!p||!p.hands[r.handIndex]){r.turnIndex++;r.handIndex=0;continue;}
    const h=p.hands[r.handIndex];
    if(h.done||handTotal(h.cards).total>=21){h.done=true;r.handIndex++;continue;}
    r.currentPlayerId=uid;
    if(p.ws){} else {h.done=true;r.handIndex++;continue;}
    return;
  }
  r.currentPlayerId=null; r.phase='dealer'; dealerPlay(r).catch(e=>{console.error(e);r.note='Dealer error; round cancelled.';r.phase='lobby';broadcast(r);});
}
async function dealerPlay(r){
  r.holeHidden=false;
  if(!r.players.some(p=>p.hands.some(h=>!h.surrendered&&handTotal(h.cards).total<=21))){settle(r);return;}
  while(handTotal(r.dealer).total<17) r.dealer.push(draw(r));
  settle(r);
}
function draw(r){if(!r.shoe.length)throw Error('The shoe is exhausted. The round cannot continue without repeating a card.');return r.shoe.pop();}
async function settle(r){
  if(r.settling)return;r.settling=true;
  const dt=handTotal(r.dealer).total,dn=natural({cards:r.dealer,split:false});
  for(const p of r.players){let wins=0,losses=0,pushes=0,net=0;
    for(const h of p.hands){const t=handTotal(h.cards).total;let returned=0,result='Lost';
      if(h.surrendered){returned=h.bet/2;result='Surrendered';}
      else if(t>21){result='Bust';}
      else if(natural(h)&&!dn){returned=h.bet*2.5;result='Blackjack';}
      else if(dn&&!natural(h)){result='Lost';}
      else if(dt>21||t>dt){returned=h.bet*2;result='Won';}
      else if(t===dt){returned=h.bet;result='Push';}
      p.bankroll=money(p.bankroll+returned);const delta=money(returned-h.bet);net=money(net+delta);h.result={label:result,net:delta};
      if(delta>0)wins++;else if(delta<0)losses++;else pushes++;
    }
    p.stats={wins,losses,pushes,net};
    await pool.query(`UPDATE bj_users SET bankroll=bankroll+$1,wins=wins+$2,losses=losses+$3,pushes=pushes+$4,net=net+$5 WHERE id=$6`,[net,wins,losses,pushes,net,p.userId]);
    const refreshed=await pool.query('SELECT id,username,bankroll,wins,losses,pushes,net FROM bj_users WHERE id=$1',[p.userId]);
    if(refreshed.rows[0]){p.bankroll=money(refreshed.rows[0].bankroll);if(p.ws){p.ws.user=profile(refreshed.rows[0]);send(p.ws,'profile',{profile:profile(refreshed.rows[0])});}}
  }
  r.settling=false;r.phase='settled';r.settledAt=Date.now();r.currentPlayerId=null;r.note=dn?'Dealer has blackjack.':dt>21?'Dealer busts.':dt<17?'All hands are out, so the dealer does not draw.':'Dealer has '+dt+'.';for(const p of r.players){p.last=p.hands.length?p.hands.map(h=>`${h.result.label} ${h.result.net>=0?'+':''}${h.result.net.toFixed(2)}`).join(', '):null;if(p.nextBet!=null){p.bet=p.nextBet;p.nextBet=null;}if(p.bet>p.bankroll)p.bet=0;}prune(r);broadcast(r);
}
function startRound(r){
  if(r.phase!=='lobby'&&r.phase!=='settled')throw Error('A round is already in progress.');
  const betting=r.players.filter(p=>p.ws&&p.bet>0&&p.bet<=p.bankroll);
  if(betting.length<2)throw Error('At least two players need to place a bet.');
  clearTimeout(r.dealTimer);r.dealAt=0;r.settledAt=0;
  if(r.dealer.length)r.discard.push(...r.dealer);
  for(const p of r.players)for(const h of p.hands)r.discard.push(...h.cards);
  r.dealer=[];for(const p of r.players)p.hands=[];
  if(!r.shoe.length)r.shoe=shuffledShoe(6);
  if(r.discard.length>=Math.ceil(6*52*2/3)){r.shoe=shuffleCards([...r.shoe,...r.discard]);r.discard=[];r.note='The full six-deck shoe was collected and reshuffled at two-thirds penetration.';}else r.note='';
  r.holeHidden=true;r.phase='play';r.currentHand=0;r.turnOrder=betting.map(p=>p.userId);r.turnIndex=0;r.handIndex=0;
  for(const p of betting){p.bankroll=money(p.bankroll-p.bet);p.hands=[{cards:[draw(r)],bet:p.bet,done:false,split:false,surrendered:false,result:null}];}
  r.dealer=[draw(r)];
  for(const p of betting)p.hands[0].cards.push(draw(r));
  r.dealer.push(draw(r));
  if(handTotal(r.dealer).total===21){r.holeHidden=false;settle(r);return;}
  // Natural player hands stand automatically.
  nextTurn(r);broadcast(r);
}
function playerAction(r,p,action){
  if(r.phase!=='play'||r.currentPlayerId!==p.userId)throw Error('It is not your turn.');
  const h=p.hands[r.handIndex];if(!h||h.done)throw Error('This hand is already complete.');
  const t=handTotal(h.cards).total,two=h.cards.length===2;
  if(action==='hit'){
    const c=draw(r);h.cards.push(c);if(handTotal(h.cards).total>=21)h.done=true;
  }else if(action==='stand'){h.done=true;
  }else if(action==='double'){
    if(!two||p.bankroll<h.bet)throw Error('Double is not available.');p.bankroll=money(p.bankroll-h.bet);h.bet=money(h.bet*2);h.cards.push(draw(r));h.done=true;
  }else if(action==='split'){
    if(!two||p.hands.length>=4||p.bankroll<h.bet||cardValue(h.cards[0])!==cardValue(h.cards[1]))throw Error('Split is not available.');
    p.bankroll=money(p.bankroll-h.bet);const moved=h.cards.pop(),splitAces=moved.r==='A';const nh={cards:[moved],bet:h.bet,done:false,split:true,surrendered:false,result:null};p.hands.splice(r.handIndex+1,0,nh);h.split=true;h.cards.push(draw(r));nh.cards.push(draw(r));
    if(splitAces){h.done=true;nh.done=true;}else{if(handTotal(h.cards).total>=21)h.done=true;if(handTotal(nh.cards).total>=21)nh.done=true;}
  }else if(action==='surrender'){
    if(!two||h.split)throw Error('Surrender is not available.');h.surrendered=true;h.done=true;
  }else throw Error('Unknown action.');
  if(h.done){r.handIndex++;nextTurn(r);}broadcast(r);
}
function leaveRoom(ws){const r=roomFor(ws);if(!r)return;const uid=String(ws.user?.id||'');const departing=r.players.find(p=>p.userId===uid);if(departing)for(const h of departing.hands)r.discard.push(...h.cards);r.players=r.players.filter(p=>p.userId!==uid);ws.roomCode=null;
  if(!r.players.length){destroy(r);pushTables();return;}
  if(r.hostId===uid)r.hostId=r.players[0].userId;
  if(r.phase==='play'&&r.currentPlayerId===uid){r.currentPlayerId=null;r.turnIndex++;r.handIndex=0;nextTurn(r);}
  broadcast(r);
}
async function handle(ws,msg){
  if(!msg||typeof msg!=='object'||typeof msg.type!=='string')return;
  if(msg.type==='register'||msg.type==='login'){
    const username=String(msg.username||'').trim();const password=String(msg.password||'');
    if(!/^[A-Za-z0-9_]{3,18}$/.test(username)||password.length<8||password.length>128)return sendError(ws,'Use a 3–18 character username (letters, numbers, underscore) and a password of at least 8 characters.');
    if(msg.type==='register'&&msg.adult!==true)return sendError(ws,'You must be 18 or older to register.');
    let user;
    if(msg.type==='register'){
      try{const ph=await bcrypt.hash(password,12);const q=await pool.query('INSERT INTO bj_users(username,password_hash) VALUES($1,$2) RETURNING id,username,bankroll,wins,losses,pushes,net',[username,ph]);user=q.rows[0];}
      catch(e){if(e.code==='23505')return sendError(ws,'That username is already taken.');throw e;}
    }else{
      const q=await pool.query('SELECT id,username,password_hash,bankroll,wins,losses,pushes,net FROM bj_users WHERE lower(username)=lower($1) AND NOT EXISTS(SELECT 1 FROM bj_user_suspensions s WHERE s.user_id=bj_users.id)',[username]);
      if(!q.rows[0]||!(await bcrypt.compare(password,q.rows[0].password_hash)))return sendError(ws,'Incorrect username or password.');user=q.rows[0];
    }
    const token=await issueSession(user.id);ws.user=profile(user);send(ws,'authenticated',{token,profile:profile(user),ads:await adsFor(user.id)});return;
  }
  if(msg.type==='auth'){
    const user=await getUser(msg.token);if(!user)return sendError(ws,'Session expired. Please log in again.');
    const suspended=await pool.query('SELECT 1 FROM bj_user_suspensions WHERE user_id=$1',[user.id]);if(suspended.rows.length)return sendError(ws,'This account is suspended.');ws.user=profile(user);
    const seated=[...rooms.values()].map(r=>({r,p:r.players.find(p=>p.userId===String(user.id))})).find(x=>x.p);
    if(seated){const {r,p}=seated;clearTimeout(p.reconnectTimer);p.reconnectTimer=null;p.ws=ws;p.name=user.username;ws.roomCode=r.code;}
    send(ws,'authenticated',{profile:profile(user),ads:await adsFor(user.id)});
    if(seated)broadcast(seated.r);
    return;
  }
  if(msg.type==='leaderboard'){
    const q=await pool.query('SELECT username,bankroll,wins,losses,pushes,net FROM bj_users ORDER BY bankroll DESC,net DESC LIMIT 20');send(ws,'leaderboard',{rows:q.rows.map(x=>({username:x.username,bankroll:money(x.bankroll),wins:Number(x.wins),losses:Number(x.losses),pushes:Number(x.pushes),net:money(x.net)}))});return;
  }
  if(!ws.user)return sendError(ws,'Please log in first.');
  if(msg.type==='tables'){send(ws,'tables',{tables:tableList()});return;}
  if((msg.type==='create'||msg.type==='join')&&seatedElsewhere(ws.user.id,msg.type==='join'?String(msg.code||'').toUpperCase():ws.roomCode))return sendError(ws,'This account is already seated at another table.');
  if(msg.type==='create'){
    const existingRoom=roomFor(ws);if(existingRoom&&busyRound(existingRoom))return sendError(ws,'Finish the current round before creating or joining another room.');
    leaveRoom(ws);let code;do{code=randomCode()}while(rooms.has(code));const room={code,isPublic:msg.public===true,hostId:ws.user.id,players:[{userId:ws.user.id,name:ws.user.username,bankroll:ws.user.bankroll,bet:0,hands:[],ws,stats:null}],phase:'lobby',dealer:[],holeHidden:true,shoe:shuffledShoe(6),discard:[],turnOrder:[],turnIndex:0,handIndex:0,currentPlayerId:null,note:msg.public===true?'Public table open. The deal starts once two players bet.':'Room created. Share the code with friends. The deal starts once two players bet.'};rooms.set(code,room);ws.roomCode=code;broadcast(room);return;
  }
  if(msg.type==='join'){
    const existingRoom=roomFor(ws);if(existingRoom&&busyRound(existingRoom))return sendError(ws,'Finish the current round before creating or joining another room.');
    if(ws.roomCode!==String(msg.code||'').toUpperCase())leaveRoom(ws);const code=String(msg.code||'').toUpperCase().replace(/[^A-Z0-9]/g,'');const r=rooms.get(code);if(!r)return sendError(ws,'Room not found. Check the code.');    const existing=r.players.find(p=>p.userId===ws.user.id);if(existing){existing.ws=ws;existing.name=ws.user.username;ws.roomCode=code;broadcast(r);return;}
    if(r.players.length>=6)return sendError(ws,'This table is full (six players maximum).');
    r.players.push({userId:ws.user.id,name:ws.user.username,bankroll:ws.user.bankroll,bet:0,hands:[],ws,stats:null});ws.roomCode=code;broadcast(r);return;
  }
  if(msg.type==='leave'){const r=roomFor(ws);if(r&&busyRound(r)&&playerFor(r,ws)?.hands.length)return sendError(ws,'You cannot leave during a live round. You can leave after it settles.');leaveRoom(ws);send(ws,'left');return;}
  if(msg.type==='bet'){
    const r=getRoom(ws);if(!r)return;const p=playerFor(r,ws),v=Number(msg.amount);if(!Number.isFinite(v)||(v!==0&&v<1)||v>p.bankroll||v>1000000)return sendError(ws,'Bet must be between 1 and your available bankroll.');p.sitting=v===0;if(busyRound(r))p.nextBet=money(v);else{p.bet=money(v);r.phase='lobby';}broadcast(r);return;
  }
  if(msg.type==='delete'){
    if(seatedElsewhere(ws.user.id,null))return sendError(ws,'Leave your table first.');
    const suspended=await pool.query('SELECT 1 FROM bj_user_suspensions WHERE user_id=$1',[ws.user.id]);if(suspended.rows.length)return sendError(ws,'This account is suspended.');
    await pool.query('DELETE FROM bj_users WHERE id=$1',[ws.user.id]);ws.user=null;send(ws,'deleted');return;
  }
  if(msg.type==='adStart'){ws.adStarted=AD_CLIENT&&!seatedElsewhere(ws.user.id,null)?Date.now():0;return;}
  if(msg.type==='adViewed'){
    // AdSense only reports completion to the browser: require a started ad, a minimum duration and a daily cap.
    const started=ws.adStarted;ws.adStarted=0;
    if(!started||Date.now()-started<4500||!(await adsFor(ws.user.id)).left)return sendError(ws,'No ad reward available.');
    await pool.query('INSERT INTO bj_ad_rewards(tid,user_id) VALUES($1,$2)',[crypto.randomUUID(),ws.user.id]);
    await pool.query('UPDATE bj_users SET bankroll=bankroll+$1 WHERE id=$2',[AD_CHIPS,ws.user.id]);
    ws.user.bankroll=money(ws.user.bankroll+AD_CHIPS);send(ws,'profile',{profile:ws.user});send(ws,'adReward',{ads:await adsFor(ws.user.id)});return;
  }
  if(msg.type==='action'){
    const r=getRoom(ws);if(!r)return;const p=playerFor(r,ws);try{playerAction(r,p,String(msg.action||''));}catch(e){return sendError(ws,e.message);}return;
  }
  sendError(ws,'Unknown command.');
}
const RECONNECT_GRACE_MS=120000;
wss.on('connection',ws=>{
  ws.isAlive=true;ws.on('pong',()=>ws.isAlive=true);
  ws.on('message',raw=>{let msg;try{msg=JSON.parse(raw.toString());}catch{return sendError(ws,'Invalid message.');}handle(ws,msg).catch(e=>{console.error(e);sendError(ws,'Server error. Please try again.');});});
  ws.on('close',()=>{const r=roomFor(ws);if(r){const p=playerFor(r,ws);if(p&&p.ws===ws){p.ws=null;if(r.hostId===p.userId){const replacement=r.players.find(x=>x.ws);if(replacement)r.hostId=replacement.userId;}if(r.phase==='play'&&r.currentPlayerId===p.userId){const h=p.hands[r.handIndex];if(h)h.done=true;r.handIndex++;nextTurn(r);}clearTimeout(p.reconnectTimer);p.reconnectTimer=setTimeout(()=>{if(p.ws)return;p.reconnectTimer=null;const i=r.players.indexOf(p);if(i>=0)r.players.splice(i,1);if(r.hostId===p.userId)r.hostId=r.players.find(x=>x.ws)?.userId||r.players[0]?.userId;if(!r.players.length)destroy(r);else{prune(r);broadcast(r);}pushTables();},RECONNECT_GRACE_MS);broadcast(r);}}});
});
setInterval(()=>{for(const ws of wss.clients){if(!ws.isAlive){ws.terminate();continue;}ws.isAlive=false;ws.ping();}},25000).unref();
initDb().then(()=>server.listen(PORT,()=>console.log(`blackJ online listening on ${PORT}`))).catch(e=>{console.error('Database initialization failed:',e);process.exit(1);});

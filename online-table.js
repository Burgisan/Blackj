// Public table lobby and felt table view for online mode.
(() => {
const style = document.createElement('style');
style.textContent = `
#otable{position:fixed;inset:0;z-index:5;display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:14px;padding:clamp(12px,2vw,24px);background:radial-gradient(ellipse at 50% -20%,#183b31 0%,#0b211b 45%,#07110f 85%);color:#edf4f0;font:14px/1.45 Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;overflow:hidden}
#otable[hidden]{display:none}
#otable button,#otable input{font:inherit}
#otable button{min-height:40px;padding:8px 14px;border:1px solid #35483f;border-radius:9px;background:#172522;color:#edf4f0;font-size:13px;font-weight:650;cursor:pointer;transition:background .16s,border-color .16s,transform .16s}
#otable button:hover:not(:disabled){background:#21352e;border-color:#78917f;transform:translateY(-1px)}
#otable button.go{background:linear-gradient(180deg,#e3c77f,#c7a85a);border-color:#e8d18f;color:#142018}
#otable button:disabled{opacity:.34;cursor:default}
#otable input{width:100px;min-height:40px;padding:7px 10px;border:1px solid #35483f;border-radius:9px;background:#101d19;color:#edf4f0;font-variant-numeric:tabular-nums}
.ot-top{width:min(100%,1320px);margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 2px}
.ot-top strong{display:flex;align-items:center;gap:12px;font-size:15px;font-weight:700;letter-spacing:.01em}
.ot-top strong:before{content:"bJ";display:grid;place-items:center;width:34px;height:34px;border:1px solid #d6b46a66;border-radius:10px;color:#e4c77f;background:#172522;font-size:15px;font-weight:800}
.online-room-code{display:inline-flex;align-items:center;padding:5px 10px;border:1px solid #d6b46a55;border-radius:7px;background:#d6b46a12;color:#e4c77f;font-size:12px;letter-spacing:.17em;font-weight:800}
#otClock{margin-left:auto;color:#a6b8ae;font-size:12px;font-variant-numeric:tabular-nums}
.ot-scroll{display:grid;place-items:center;overflow:auto;min-height:0;padding:2px}
.ot-felt{position:relative;width:min(100%,1320px);height:100%;min-height:440px;max-height:850px;overflow:hidden;border:1px solid #426653;border-radius:28px;background:radial-gradient(ellipse at 50% 34%,#14513b 0%,#0c382a 58%,#09271f 100%);box-shadow:inset 0 0 0 7px #071a1433,inset 0 0 70px #020b0877,0 22px 65px #0005}
.ot-felt:before{content:"";position:absolute;inset:22px;border:1px solid #b5c7a51c;border-radius:22px;pointer-events:none}
.ot-felt:after{content:"";position:absolute;left:15%;right:15%;top:32%;height:1px;background:linear-gradient(90deg,transparent,#d6b46a26,transparent);pointer-events:none}
.ot-dealer{position:absolute;top:5%;left:0;right:0;text-align:center;z-index:1}
.ot-dealer>strong{display:inline-block;color:#d7e3da;font-size:11px;text-transform:uppercase;letter-spacing:.2em;font-weight:750}
.ot-dealer .online-hand{justify-content:center;margin:9px 0 3px}
.ot-dealer>div:last-child{color:#a7b9ae;font-size:12px}
.ot-seat{position:absolute;z-index:2;transform:translateX(-50%);width:clamp(132px,15%,190px);min-width:0;padding:12px 10px 11px;text-align:center;font-size:12px;border:1px solid #e0e9df1e;border-radius:14px;background:linear-gradient(145deg,#10251fef,#0b1c18ed);box-shadow:0 8px 24px #0003;transition:border-color .18s,background .18s,box-shadow .18s}
.ot-seat.turn{border-color:#d6b46a;background:linear-gradient(145deg,#20372a,#10251e);box-shadow:0 0 0 2px #d6b46a1c,0 10px 30px #0005}
.ot-seat.me{border-color:#d6b46a55}
.ot-seat strong{display:block;margin-top:8px;color:#f0f5f1;font-size:13px;font-weight:750}
.ot-seat .seat-bankroll{display:block;margin-top:2px;color:#a9b9af;font-size:11px;font-variant-numeric:tabular-nums}
.ot-seat .seat-bet{display:inline-block;margin-top:6px;padding:3px 8px;border-radius:6px;background:#ffffff0b;color:#d8c58d;font-size:11px;font-weight:650;font-variant-numeric:tabular-nums}
.ot-seat .seat-last{display:block;margin-top:5px;color:#a9b9af;font-size:10px}
.ot-seat .online-hand,.ot-dealer .online-hand{display:flex;justify-content:center;gap:4px;flex-wrap:wrap;margin:6px 0}
#otable .online-cardface{min-width:31px;height:43px;padding:3px;border-radius:6px;background:#f7f7f2;color:#18231f;font-size:14px;box-shadow:0 3px 8px #0004}
#otable .online-cardface.red{color:#b3202e}
#otable .online-cardface.hidden-card{background:repeating-linear-gradient(45deg,#263f35 0 4px,#172c24 4px 8px);border:1px solid #829a8a}
.ot-bar{width:min(100%,1320px);margin:0 auto;display:flex;justify-content:center;align-items:center;gap:8px;flex-wrap:wrap}
.ot-bar:empty{display:none}
.ot-actions{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;width:min(100%,560px);margin:2px auto 0}
#otable .ot-actions button{height:48px;min-width:0;padding:0 5px;font-size:13px;letter-spacing:.01em}
#otError{min-height:18px;margin:5px auto 0;color:#ff9da3;font-size:12px;text-align:center}
.ot-lobby-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:4px 0 10px}
.ot-lobby-head>div{display:grid;gap:2px;text-align:left}
.ot-lobby-head strong{font-size:14px;color:#edf4f0}
.ot-lobby-head span{font-size:12px;color:#91a29a}
#otList{display:grid;gap:7px}
.ot-lobby-table{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 12px;border:1px solid #35483f;border-radius:10px;background:#101b19}
.ot-lobby-table>div{display:grid;gap:3px;min-width:0;text-align:left}
.ot-lobby-table strong{overflow-wrap:anywhere;color:#edf4f0;font-size:13px}
.ot-lobby-table span,.ot-empty{color:#91a29a;font-size:12px}
.ot-empty{padding:12px;border:1px dashed #35483f;border-radius:10px;text-align:center}
@media(max-width:760px){#otable{gap:9px;padding:10px}.ot-top{flex-wrap:wrap}.ot-top strong{font-size:13px}#otClock{order:3;width:100%;margin:0;text-align:center}.ot-scroll{display:block}.ot-felt{height:auto;min-height:0;max-height:none;padding:14px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;align-content:start;border-radius:20px}.ot-felt:before{inset:8px;border-radius:14px}.ot-felt:after{display:none}.ot-dealer{position:relative;inset:auto;grid-column:1/-1;padding:8px 0 12px;margin-bottom:2px;border-bottom:1px solid #d6b46a25}.ot-seat{position:relative;inset:auto!important;transform:none;width:auto;min-width:0;padding:10px 5px}.ot-seat strong{overflow-wrap:anywhere}.ot-seat .online-hand{gap:3px}#otable .online-cardface{min-width:27px;height:38px;font-size:12px}}
@media(max-width:500px){.ot-lobby-head{align-items:flex-start}.ot-lobby-table{align-items:flex-start}.ot-lobby-table button{white-space:nowrap}}
@media(max-width:390px){.ot-felt{gap:6px;padding:10px}.ot-seat{padding:8px 3px}.ot-seat strong{font-size:12px}.ot-seat .seat-bankroll,.ot-seat .seat-last{font-size:10px}}
@media(orientation:landscape) and (max-width:760px){.ot-felt{grid-template-columns:repeat(3,minmax(0,1fr))}.ot-dealer{grid-column:1/-1}}
@media(prefers-reduced-motion:reduce){#otable button,.ot-seat{transition:none}}
`;
document.head.append(style);
const view = document.createElement('div');
view.id = 'otable'; view.hidden = true;
$('onlinePanel').append(view);
const lobby = document.createElement('div');
lobby.innerHTML = '<div class="ot-lobby-head"><div><strong>Public tables</strong><span>Find a seat or open a new table.</span></div><button id="otPublic" class="go">Open table</button></div><div id="otList">No public tables yet.</div>';
lobby.style.display = 'grid'; lobby.style.gap = '10px';
$('otTables').append(lobby);
$('otPlay').onclick = () => ($('otList').querySelector('[data-join]:not([disabled])') || $('otPublic')).click();
document.querySelectorAll('#onlinePanel [data-tab]').forEach(b => b.onclick = () => {
  const box = b.closest('#onlineAuth, #onlineGame');
  box.querySelectorAll('[data-tab]').forEach(t => t.setAttribute('aria-selected', t === b));
  box.querySelectorAll('[data-pane]').forEach(p => p.hidden = p.dataset.pane !== b.dataset.tab);
  if (b.dataset.tab === 'ranks') onlineSend('leaderboard');
});
$('otPublic').onclick = () => onlineSend('create', {public: true});
$('onlineTable').closest('.online-card').hidden = true;

let bet = 25, clock = null;

let ads = null;
// Google AdSense H5 rewarded ads. The buttons are always shown; nothing from Google loads before consent.
const CONSENT = 'blackj_ad_consent';
let adConfigData = {}, showAd = null, onReward = null;
const agreed = () => { try { return localStorage.getItem(CONSENT) === '1'; } catch { return false; } };
const toast = document.createElement('div');
toast.style.cssText = 'position:fixed;top:10px;left:10px;right:10px;margin:auto;max-width:480px;z-index:200;background:#0d2a3a;border:1px solid #d8b25e;border-radius:8px;padding:12px;text-align:center;color:#fff';
toast.hidden = true; document.body.append(toast);
function note(html, ms = 4000) { toast.innerHTML = html; toast.hidden = false; clearTimeout(toast.t); if (ms) toast.t = setTimeout(() => toast.hidden = true, ms); }
// The static AdSense site code is loaded from index.html. Actual rewarded
// placements are still initialized only after the player gives ad consent.
let adsReady = false, adPlacementPending = false, rewardJustViewed = false, lastAdStatus = 'not requested';
function initializeAdPlacementApi() {
  if (adsReady || !agreed()) return;
  if (window.__blackjAdSenseFailed) {
    note('Google ads could not be loaded. Check the publisher ID, AdSense approval and browser ad-blocking settings.');
    return;
  }
  window.adConfig({preloadAdBreaks: 'on', onReady: () => {
    adsReady = true;
    prepareAd();
  }});
}
function prepareAd() {
  if (!adsReady || typeof window.adBreak !== 'function' || adPlacementPending) return;
  showAd = null;
  adPlacementPending = true;
  window.adBreak({type: 'reward', name: 'lobby-chips',
    beforeReward: show => { showAd = show; },
    adViewed: () => { rewardJustViewed = true; const reward = onReward; onReward = null; reward?.(); },
    adDismissed: () => note('The ad was closed early, so no chips were added.'),
    adBreakDone: info => {
      adPlacementPending = false;
      lastAdStatus = info?.breakStatus || 'unknown';
      if (rewardJustViewed) { rewardJustViewed = false; setTimeout(prepareAd, 0); }
    }});
}
function loadAds() {
  if (!adConfigData.client || !agreed()) return;
  const s = $('adsenseSdk');
  if (!s) return note('The AdSense site code is missing from this page.');
  if (window.__blackjAdSenseFailed) {
    note('Google ads could not be loaded. Check the publisher ID, AdSense approval and browser ad-blocking settings.');
    return;
  }
  if (window.__blackjAdSenseLoaded) {
    initializeAdPlacementApi();
  } else {
    s.addEventListener('load', initializeAdPlacementApi, {once: true});
    s.addEventListener('error', () => {
      window.__blackjAdSenseFailed = true;
      note('Google ads could not be loaded. Check the publisher ID, AdSense approval and browser ad-blocking settings.');
    }, {once: true});
  }
}
fetch('/ad-config').then(r => r.json()).then(c => { adConfigData = c; loadAds(); }).catch(() => {});
window.watchAd = (reward, started) => {
  if (adConfigData.client === null) return note('Rewarded ads are not configured on this server yet. No chips were added.');
  if (!adConfigData.client) return note('Still loading. Try again in a moment.');
  if (!agreed()) {
    note('Ads are provided by Google, which receives your IP address and device data and may set cookies. <a href="/datenschutz" target="_blank">Privacy policy</a><br><button id="otAgree" class="go">Agree</button> <button id="otNo">No</button>', 0);
    $('otAgree').onclick = () => { try { localStorage.setItem(CONSENT, '1'); } catch {} loadAds(); note('Ads enabled. Press the button again to watch.'); };
    $('otNo').onclick = () => toast.hidden = true;
    return;
  }
  if (!showAd) {
    if ($('adsenseSdk') && adsReady) prepareAd();
    const status = adPlacementPending ? 'Google is still checking for an eligible ad.' :
      lastAdStatus === 'not requested' ? 'The ad placement has not been requested yet.' :
      'Google placement status: ' + lastAdStatus + '.';
    return note(status + ' This can mean no suitable ad was available, the placement was capped, or the publisher is not enabled for H5 Games ads. Try again shortly.');
  }
  onReward = () => { reward(); };
  started?.(); const show = showAd; showAd = null; show();
};
function showAdButton() {
  const left = ads?.left;
  adRow.innerHTML = `<button id="otChips" ${left === 0 ? 'disabled' : ''}>${left === 0 ? 'Daily ad limit reached' : 'Watch ad: +100 chips'}</button>`;
  $('otChips').onclick = () => { if (!onlineRoom) watchAd(() => onlineSend('adViewed'), () => onlineSend('adStart')); };
  $('otWithdraw').hidden = !agreed();
  $('otWithdraw').onclick = () => { try { localStorage.removeItem(CONSENT); } catch {} location.reload(); };
}
const adRow = document.createElement('div'); adRow.className = 'online-row';
$('otWallet').append(adRow);
showAdButton();

const legal = '<a href="/impressum" target="_blank">Impressum</a> · <a href="/datenschutz" target="_blank">Privacy</a> · <a href="/terms" target="_blank">Terms</a>';
document.querySelector('.online-shell').insertAdjacentHTML('beforeend', `<p class="online-note">${legal}</p>`);
$('onlineRegister').parentElement.insertAdjacentHTML('beforebegin', '<label class="online-row"><input id="otAdult" type="checkbox" style="flex:none"> I am 18 or older and accept the <a href="/terms" target="_blank">terms</a>.</label>');
$('onlineRegister').onclick = () => $('otAdult').checked ? onlineSend('register', {...onlineCredentials('Reg'), adult: true}) : onlineStatus('Please confirm that you are 18 or older.', true);
$('onlineLogout').insertAdjacentHTML('afterend', '<button id="otDelete">Delete account</button>');
$('otDelete').onclick = e => {
  if (e.target.dataset.sure) return onlineSend('delete');
  e.target.dataset.sure = 1; e.target.textContent = 'Click again to delete for good';
  setTimeout(() => { delete e.target.dataset.sure; e.target.textContent = 'Delete account'; }, 4000);
};
const esc = escapeOnline;
function list(tables) {
  $('otList').innerHTML = tables.length ? tables.map(t => `<div class="ot-lobby-table"><div><strong>${t.players.map(esc).join(', ')}</strong><span>${t.players.length}/6 seats · ${t.playing ? 'Round in progress' : 'Taking bets'}</span></div><button data-join="${esc(t.code)}" ${t.players.length >= 6 ? 'disabled' : ''}>${t.players.length >= 6 ? 'Full' : 'Join table'}</button></div>`).join('') : '<div class="ot-empty">No public tables yet. Open one to get started.</div>';
  $('otList').querySelectorAll('[data-join]').forEach(b => b.onclick = () => onlineSend('join', {code: b.dataset.join}));
}
const connect = onlineConnect;
onlineConnect = function () {
  const before = onlineSocket;
  connect();
  if (onlineSocket !== before) {
    onlineSocket.addEventListener('message', e => {
      const m = JSON.parse(e.data);
      if (m.type === 'tables') list(m.tables);
      if (m.type === 'deleted') { localStorage.removeItem('blackj_online_token'); location.reload(); }
      if (m.type === 'authenticated' || m.type === 'adReward') { ads = m.ads; showAdButton(); }
      if (m.type === 'adReward') { onlineStatus('+100 chips added.'); note('+100 chips added.'); }
      if (m.type === 'authenticated') onlineSend('tables');
      if (m.type === 'left') onlineSend('tables');
    });
    onlineSocket.addEventListener('close', () => { onlineStatus('Connection lost. Tap or press a key to reconnect.', true); });
  }
};
// Reconnect on the next user interaction, without forcing a page reload. The server
// retains a disconnected seat briefly and restores it when the session authenticates.
let reconnectAttempt = false;
function reconnectOnActivity() {
  if ($('onlinePanel').hidden || !onlineToken) return;
  if (onlineSocket && [WebSocket.OPEN, WebSocket.CONNECTING].includes(onlineSocket.readyState)) return;
  if (reconnectAttempt) return;
  reconnectAttempt = true;
  onlineConnect();
  setTimeout(() => { reconnectAttempt = false; }, 1500);
}
['pointerdown','keydown','touchstart','focusin'].forEach(type => document.addEventListener(type, reconnectOnActivity, {passive:true}));
const status = onlineStatus;
onlineStatus = function (text, isError) {
  status(text, isError);
  const n = $('otError');
  if (n && isError) n.textContent = text;
};

const online21Celebrated = new Set();
renderOnlineRoom = function () {
  const r = onlineRoom;
  clearInterval(clock);
  view.hidden = !r;
  if (!r) { view.innerHTML = ''; return; }
  const me = r.players.find(p => p.userId === onlineUserId);
  const open = r.phase === 'lobby' || r.phase === 'settled';
  const mine = r.phase === 'play' && r.currentUserId === onlineUserId;
  const n = r.players.length;
  const seats = r.players.map((p, i) => {
    const x = n === 1 ? 50 : 10 + 80 * i / (n - 1), y = 62 - Math.pow((x - 50) / 40, 2) * 20;
    const hands = p.hands.map((h, k) => {
      const key = p.userId + ':' + k + ':' + h.cards.map(c => c.id || c.r + c.s).join('|');
      const celebrate = h.total === 21 && !online21Celebrated.has(key);
      if (celebrate) { online21Celebrated.add(key); if (online21Celebrated.size > 500) online21Celebrated.delete(online21Celebrated.values().next().value); }
      return `<div class="online-hand${celebrate ? ' twenty-one-celebrate' : ''}">${h.cards.map(onlineCard).join('')}</div><div>${h.total}${p.hands.length > 1 && p.userId === r.currentUserId && k === r.currentHand ? ', playing' : ''}${h.result ? ` ${esc(h.result.label)} ${h.result.net >= 0 ? '+' : ''}${h.result.net.toFixed(2)}` : ''}</div>`;
    }).join('');
    return `<div class="ot-seat ${p.userId === r.currentUserId ? 'turn' : ''} ${p === me ? 'me' : ''}" style="left:${x}%;top:${y - 18}%">${hands}<strong>${esc(p.name)}${p === me ? ' · You' : ''}</strong><span class="seat-bankroll">${p.bankroll.toFixed(2)} chips</span><span class="seat-bet">${p.bet ? 'Bet ' + p.bet : p.sitting ? 'Sitting out' : 'No bet'}${p.nextBet != null ? ' · Next ' + p.nextBet : ''}</span>${r.phase === 'play' && p.last ? '<span class="seat-last">Last: ${esc(p.last)}</span>' : ''}${p.online ? '' : '<span class="seat-last">Disconnected</span>'}</div>`;
  }).join('');
  let bar = '';
  if (me) bar = `<input id="otBet" type="number" min="1" max="${me.bankroll}" value="${Math.min(bet, me.bankroll)}" aria-label="Your bet" style="width:90px"><button id="otSet" class="go">Place bet</button><button id="otSit" ${me.sitting ? 'disabled' : ''}>Sit out</button>`;
  if (me && me.bankroll < 1 && !(r.phase === 'play' && me.hands.length)) bar = '<button data-send="leave" class="go">Watch ad for chips (leaves table)</button>';
  // The five action buttons are always drawn in the same slots; unavailable ones are only disabled.
  let actions = '';
  if (me) {
    const h = mine ? me.hands[r.currentHand] : null, two = h && h.cards.length === 2;
    const val = c => c.r === 'A' ? 11 : ['J', 'Q', 'K'].includes(c.r) ? 10 : +c.r;
    const can = {hit: !!h, stand: !!h, double: two && me.bankroll >= h.bet, split: two && me.hands.length < 4 && me.bankroll >= h.bet && val(h.cards[0]) === val(h.cards[1]), surrender: two && me.hands.length === 1};
    actions = `<div class="ot-actions">${Object.keys(can).map(a => `<button data-act="${a}" class="go" ${can[a] ? '' : 'disabled'}>${a[0].toUpperCase() + a.slice(1)}</button>`).join('')}</div>`;
  }
  const scrolled = view.querySelector('.ot-scroll')?.scrollTop || 0;
  view.innerHTML = `<div class="ot-top"><strong><span>${r.isPublic ? 'Public table' : 'Private room'}</span><span class="online-room-code">${esc(r.code)}</span></strong><span id="otClock"></span><button data-send="leave">Leave table</button></div>
  <div class="ot-scroll"><div class="ot-felt"><div class="ot-dealer"><strong>Dealer ${r.dealer.length ? r.dealerTotal : ''}</strong><div class="online-hand">${r.dealer.map(onlineCard).join('')}</div><div>${esc(r.note)}</div></div>${seats}</div></div>
  <div><div class="ot-bar">${bar}</div><div id="otError" class="online-error" role="status" style="text-align:center"></div>${actions}</div>`;
  view.querySelector('.ot-scroll').scrollTop = scrolled;
  if ($('otBet')) {
    $('otBet').oninput = e => bet = +e.target.value;
    $('otSet').onclick = () => onlineSend('bet', {amount: +$('otBet').value});
    if ($('otSit')) $('otSit').onclick = () => onlineSend('bet', {amount: 0});
  }
  view.querySelectorAll('[data-send]').forEach(b => b.onclick = () => onlineSend(b.dataset.send));
  view.querySelectorAll('[data-act]').forEach(b => b.onclick = () => onlineSend('action', {action: b.dataset.act}));
  const end = Date.now() + (r.turnMs || r.dealMs);
  const tick = () => {
    const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    $('otClock').textContent = r.turnMs ? `${mine ? 'Your turn' : 'Turn'}: ${s}s` : r.dealMs ? (me && !me.bet && !me.sitting ? `Place your bet: ${s}s` : `Dealing in ${s}s`) : open ? (r.players.some(p => p.bet) ? 'Waiting for a second bet' : 'Place your bets') : '';
  };
  tick(); clock = setInterval(tick, 500);
};
})();

// Public table lobby and felt table view for online mode.
(() => {
const style = document.createElement('style');
style.textContent = `
#otable{position:fixed;inset:0;z-index:5;display:grid;grid-template-rows:auto 1fr auto;gap:8px;padding:10px;background:#07141c;overflow:auto}
#otable[hidden]{display:none}
.ot-top,.ot-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center}
.ot-felt{position:relative;min-height:440px;border:10px solid #4a2c17;border-radius:24px 24px 48% 48%/24px 24px 30% 30%;background:radial-gradient(ellipse at 50% 30%,#19734c,#0b4830 75%)}
.ot-dealer{position:absolute;top:16px;left:0;right:0;text-align:center}
.ot-seat{position:absolute;transform:translateX(-50%);width:min(15.5%,170px);min-width:108px;text-align:center;font-size:13px;padding:6px 2px;border:2px solid transparent;border-radius:12px}
.ot-seat.turn{border-color:#f0d48b;background:#0006}
.ot-seat.me strong{color:#f0d48b}
.ot-seat .online-hand,.ot-dealer .online-hand{justify-content:center;gap:3px}
@media(max-width:700px){.ot-felt{border-radius:18px;display:flex;flex-wrap:wrap;align-content:flex-start;justify-content:center;gap:6px;padding:8px;min-height:0}
.ot-dealer{position:static;width:100%}.ot-seat{position:static;transform:none;width:47%}}`;
style.textContent += 'body #onlinePanel{backdrop-filter:none}';
document.head.append(style);
const view = document.createElement('div');
view.id = 'otable'; view.hidden = true;
$('onlinePanel').append(view);
const lobby = document.createElement('div');
lobby.className = 'online-card'; lobby.style.marginTop = '12px';
lobby.innerHTML = '<h3>Public tables</h3><button id="otPublic" class="go">Open a public table</button><div id="otList">No public tables yet. Open one.</div>';
$('onlineGame').insertBefore(lobby, $('onlineGame').children[1]);
$('otPublic').onclick = () => onlineSend('create', {public: true});
$('onlineCreate').textContent = 'Create private room';
$('onlineTable').closest('.online-card').hidden = true;

let bet = 25, clock = null;

// Rewarded ads play in the browser (AppLixir SDK) and are offered in the lobby only.
let ads = null;
const adRow = document.createElement('div'); adRow.className = 'online-row';
$('onlineProfile').after(adRow);
const adBox = document.createElement('div'); adBox.id = 'applixir-ad-container'; adBox.style.cssText = 'position:relative;z-index:1000';
document.body.append(adBox);
const CONSENT = 'blackj_ad_consent';
const agreed = () => { try { return localStorage.getItem(CONSENT) === '1'; } catch { return false; } };
function loadAdSdk() {
  if ($('applixirSdk')) return;
  const s = document.createElement('script');
  s.id = 'applixirSdk'; s.src = 'https://cdn.applixir.com/applixir.app.v6.1.0.js';
  document.head.append(s);
}
function playAd() {
  if (onlineRoom) return;
  if (!window.initializeAndOpenPlayer) return onlineStatus('The ad is not loaded yet. Try again, or check your ad blocker.', true);
  window.initializeAndOpenPlayer({
    apiKey: ads.key, injectionElementId: adBox.id, userId: onlineUserId,
    adStatusCallbackFn: s => { if (s.type === 'complete') onlineStatus('Ad finished. Your chips will arrive in a moment.'); },
    adErrorCallbackFn: () => onlineStatus('No ad is available right now. Try again later.', true)
  });
}
// Nothing from the ad network is loaded before the player agrees.
function showAdButton() {
  adRow.innerHTML = '';
  if (!ads) return;
  if (!agreed()) {
    adRow.innerHTML = '<p class="online-muted">Ads are provided by AppLixir (USA), which receives your IP address and device data and may set cookies. <a href="/datenschutz" target="_blank">Privacy policy</a></p><button id="otAgree" class="go">Agree and enable ads</button>';
    $('otAgree').onclick = () => { try { localStorage.setItem(CONSENT, '1'); } catch {} showAdButton(); };
    return;
  }
  loadAdSdk();
  adRow.innerHTML = `<button id="otAd" class="go" ${ads.left ? '' : 'disabled'}>${ads.left ? `Watch ad: +${ads.chips} chips` : 'Daily ad limit reached'}</button><button id="otWithdraw">Withdraw ad consent</button>`;
  $('otAd').onclick = playAd;
  $('otWithdraw').onclick = () => { try { localStorage.removeItem(CONSENT); } catch {} location.reload(); };
}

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
  $('otList').innerHTML = tables.length ? tables.map(t => `<div class="online-player"><div><strong>${t.players.map(esc).join(', ')}</strong><br>${t.players.length}/6 seats, ${t.playing ? 'round in progress' : 'taking bets'}</div><button data-join="${esc(t.code)}" ${t.players.length >= 6 ? 'disabled' : ''}>${t.players.length >= 6 ? 'Full' : 'Join'}</button></div>`).join('') : 'No public tables yet. Open one.';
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
      if (m.type === 'adReward') onlineStatus(`+${ads.chips} chips added.`);
      if (m.type === 'authenticated') onlineSend('tables');
      if (m.type === 'left') onlineSend('tables');
    });
    onlineSocket.addEventListener('close', () => { onlineRoom = null; renderOnlineRoom(); });
  }
};
const status = onlineStatus;
onlineStatus = function (text, isError) {
  status(text, isError);
  const n = $('otError');
  if (n && isError) n.textContent = text;
};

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
    const hands = p.hands.map((h, k) => `<div class="online-hand">${h.cards.map(onlineCard).join('')}</div><div>${h.total}${p.hands.length > 1 && p.userId === r.currentUserId && k === r.currentHand ? ', playing' : ''}${h.result ? ` ${esc(h.result.label)} ${h.result.net >= 0 ? '+' : ''}${h.result.net.toFixed(2)}` : ''}</div>`).join('');
    return `<div class="ot-seat ${p.userId === r.currentUserId ? 'turn' : ''} ${p === me ? 'me' : ''}" style="left:${x}%;top:${y - 18}%">${hands}<strong>${esc(p.name)}</strong><br>${p.bankroll.toFixed(2)}<br>${p.bet ? 'Bet ' + p.bet : p.sitting ? 'Sitting out' : 'No bet'}${p.nextBet != null ? ', next ' + p.nextBet : ''}${r.phase === 'play' && p.last ? '<br>Last: ' + esc(p.last) : ''}${p.online ? '' : ', disconnected'}</div>`;
  }).join('');
  let bar = '';
  if (me) bar = `<input id="otBet" type="number" min="1" max="${me.bankroll}" value="${Math.min(bet, me.bankroll)}" aria-label="Your bet" style="width:90px"><button id="otSet" class="go">Place bet</button>${!me.sitting ? '<button id="otSit">Sit out</button>' : ''}`;
  if (mine) {
    const h = me.hands[r.currentHand], two = h && h.cards.length === 2;
    const val = c => c.r === 'A' ? 11 : ['J', 'Q', 'K'].includes(c.r) ? 10 : +c.r;
    const can = {hit: true, stand: true, double: two && me.bankroll >= h.bet, split: two && me.hands.length < 4 && me.bankroll >= h.bet && val(h.cards[0]) === val(h.cards[1]), surrender: two && me.hands.length === 1};
    bar += Object.keys(can).filter(a => can[a]).map(a => `<button data-act="${a}" class="go">${a[0].toUpperCase() + a.slice(1)}</button>`).join('');
  }
  view.innerHTML = `<div class="ot-top"><strong>${r.isPublic ? 'Public table' : 'Private room'} <span class="online-room-code">${esc(r.code)}</span></strong><span id="otClock"></span><button data-send="leave">Leave table</button></div>
  <div class="ot-felt"><div class="ot-dealer"><strong>Dealer ${r.dealer.length ? r.dealerTotal : ''}</strong><div class="online-hand">${r.dealer.map(onlineCard).join('')}</div><div>${esc(r.note)}</div></div>${seats}</div>
  <div><div class="ot-bar">${bar}</div><div id="otError" class="online-error" role="status" style="text-align:center"></div></div>`;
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

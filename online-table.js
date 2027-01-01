// Public table lobby and felt table view for online mode.
(() => {
const style = document.createElement('style');
style.textContent = `
#otable{position:fixed;inset:0;z-index:5;display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:8px;padding:10px;background:#07141c;overflow:hidden}
#otable[hidden]{display:none}
.ot-scroll{display:grid;overflow:auto;min-height:0}
.ot-actions{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;width:100%;max-width:600px;margin:8px auto 0}
#otable .ot-actions button{height:48px;min-width:0;padding:0 2px;font-size:clamp(10px,3vw,15px)}
#otable .ot-actions button:disabled{opacity:.35}
.ot-top,.ot-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center}
.ot-felt{position:relative;min-height:440px;border:10px solid #4a2c17;border-radius:24px 24px 48% 48%/24px 24px 30% 30%;background:radial-gradient(ellipse at 50% 30%,#19734c,#0b4830 75%)}
.ot-dealer{position:absolute;top:16px;left:0;right:0;text-align:center}
.ot-seat{position:absolute;transform:translateX(-50%);width:min(15.5%,170px);min-width:108px;text-align:center;font-size:13px;padding:6px 2px;border:2px solid transparent;border-radius:12px}
.ot-seat.turn{border-color:#f0d48b;background:#0006}
.ot-seat.me strong{color:#f0d48b}
.ot-seat .online-hand,.ot-dealer .online-hand{justify-content:center;gap:3px}
@media(max-width:700px){.ot-felt{border-radius:18px;display:flex;flex-wrap:wrap;align-content:flex-start;justify-content:center;gap:6px;padding:8px;min-height:0}
.ot-dealer{position:static;width:100%}.ot-seat{position:static;transform:none;width:47%}}`;
style.textContent += `
.online-hand.twenty-one-celebrate{position:relative;animation:online21Glow .78s ease-out both;z-index:2}
.online-hand.twenty-one-celebrate::after{content:"21!";position:absolute;top:-15px;left:50%;transform:translateX(-50%);padding:2px 7px;border-radius:999px;background:#d9bd72;color:#111a16;font:800 10px/1.3 system-ui,sans-serif;box-shadow:0 2px 12px #e8c66b88;pointer-events:none;animation:online21Tag .9s ease-out both}
@keyframes online21Glow{0%{filter:brightness(1.7)}25%{box-shadow:0 0 0 3px #e7c56a99,0 0 24px #e7c56a88}100%{filter:none;box-shadow:none}}
@keyframes online21Tag{0%{opacity:0;translate:0 5px}20%{opacity:1}100%{opacity:0;translate:0 -9px}}
@media(prefers-reduced-motion:reduce){.online-hand.twenty-one-celebrate,.online-hand.twenty-one-celebrate::after{animation:none}.online-hand.twenty-one-celebrate::after{opacity:1}}
`;
style.textContent += 'body #onlinePanel{backdrop-filter:none}';
document.head.append(style);
const view = document.createElement('div');
view.id = 'otable'; view.hidden = true;
$('onlinePanel').append(view);
const lobby = document.createElement('div');
lobby.innerHTML = '<div id="otList">No public tables yet.</div><button id="otPublic">Open a public table</button>';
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
// Google H5 Games Ad Placement API bootstrap. These globals must exist before
// the asynchronous AdSense script loads; calls are queued until Google is ready.
window.adsbygoogle = window.adsbygoogle || [];
window.adBreak = window.adConfig = function (options) {
  (window.adsbygoogle = window.adsbygoogle || []).push(options);
};
let adsReady = false, adPlacementPending = false, rewardJustViewed = false, lastAdStatus = 'not requested';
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
  if ($('adsenseSdk')) {
    if (adsReady) prepareAd();
    return;
  }
  const s = document.createElement('script');
  s.id = 'adsenseSdk'; s.async = true; s.crossOrigin = 'anonymous';
  s.dataset.adClient = adConfigData.client;
  if (adConfigData.test) s.dataset.adbreakTest = 'on';
  s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(adConfigData.client);
  s.onload = () => {
    // Wait for Google's API and its preload step before enabling the reward button.
    window.adConfig({preloadAdBreaks: 'on', onReady: () => {
      adsReady = true;
      prepareAd();
    }});
  };
  s.onerror = () => {
    note('Google ads could not be loaded. Check the publisher ID, AdSense approval and browser ad-blocking settings.');
    s.remove();
  };
  document.head.append(s);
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
    return `<div class="ot-seat ${p.userId === r.currentUserId ? 'turn' : ''} ${p === me ? 'me' : ''}" style="left:${x}%;top:${y - 18}%">${hands}<strong>${esc(p.name)}</strong><br>${p.bankroll.toFixed(2)}<br>${p.bet ? 'Bet ' + p.bet : p.sitting ? 'Sitting out' : 'No bet'}${p.nextBet != null ? ', next ' + p.nextBet : ''}${r.phase === 'play' && p.last ? '<br>Last: ' + esc(p.last) : ''}${p.online ? '' : ', disconnected'}</div>`;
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
  view.innerHTML = `<div class="ot-top"><strong>${r.isPublic ? 'Public table' : 'Private room'} <span class="online-room-code">${esc(r.code)}</span></strong><span id="otClock"></span><button data-send="leave">Leave table</button></div>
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

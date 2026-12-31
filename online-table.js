// Public table lobby and felt table view for online mode (upgraded visuals + chat + host controls).
(() => {
  const style = document.createElement('style');
  style.textContent = `
  #otable{position:fixed;inset:0;z-index:5;display:grid;grid-template-rows:auto 1fr auto auto;gap:8px;padding:10px;background:#07141c;overflow:auto;color:#edf4f1;font-family:system-ui,sans-serif}
  #otable[hidden]{display:none}
  .ot-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}
  .ot-top-left,.ot-top-right{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
  .ot-code{font-size:22px;letter-spacing:.18em;color:#f0d48b;font-weight:800}
  .ot-felt{position:relative;min-height:460px;border:14px solid #5a3a22;border-radius:28px 28px 52% 52%/28px 28px 34% 34%;
    background:radial-gradient(ellipse at 50% 18%,#1a7a55,#0c4a34 70%,#083526);
    box-shadow:0 0 0 3px #d9b25f inset,0 18px 40px #000a;overflow:hidden}
  .ot-dealer{position:absolute;top:18px;left:0;right:0;text-align:center;z-index:2}
  .ot-dealer strong{color:#f0d48b;font-size:15px;letter-spacing:.04em}
  .ot-note{margin-top:4px;font-size:13px;color:#c8d9d4;min-height:18px}
  .ot-seat{position:absolute;transform:translateX(-50%);width:min(16%,178px);min-width:112px;text-align:center;
    font-size:12px;padding:8px 4px;border:2px solid transparent;border-radius:12px;background:#0004;backdrop-filter:blur(2px);z-index:2}
  .ot-seat.turn{border-color:#f0d48b;background:#0008;box-shadow:0 0 0 2px #f0d48b66,0 0 22px #f0d48b33}
  .ot-seat.me strong{color:#f0d48b}
  .ot-seat.offline{opacity:.55}
  .ot-seat .name{font-weight:700;font-size:13px}
  .ot-seat .meta{color:#b7c9c4;font-size:11px;margin-top:2px}
  .ot-hand{display:flex;justify-content:center;gap:0;min-height:58px;margin:4px 0 2px;padding-left:18px}
  .ot-card{display:inline-flex;flex-direction:column;justify-content:center;align-items:flex-start;
    width:42px;height:60px;margin-left:-18px;padding-left:4px;border-radius:5px;background:#fdfcf8;color:#17202a;
    font:700 14px/1.1 system-ui,sans-serif;box-shadow:-2px 1px 4px #0007;flex:none}
  .ot-card.red{color:#b3202e}
  .ot-card.back{background:repeating-linear-gradient(45deg,#b3202e 0 4px,#7d1620 4px 8px);border:2px solid #fdfcf8;align-items:center;padding:0}
  .ot-result{font:700 11px/1.2 system-ui;margin-top:2px}
  .ot-result.win{color:#8fdaa3}.ot-result.loss{color:#e58b91}.ot-result.push{color:#c7cbd0}
  .ot-timer{height:6px;border-radius:99px;background:#ffffff18;overflow:hidden;margin:6px 0 2px}
  .ot-timer>i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#f0d48b,#e4b84a);transform-origin:left;transition:transform .4s linear}
  .ot-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;padding:4px 0}
  .ot-bar input[type=number]{width:90px;min-height:40px}
  .ot-bar button{min-height:40px}
  .ot-host{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:4px}
  .ot-chat{border:1px solid #d9b25f55;border-radius:10px;background:#07141cef;max-height:160px;display:flex;flex-direction:column;overflow:hidden}
  .ot-chat-log{flex:1;overflow-y:auto;padding:8px 10px;font-size:13px;display:flex;flex-direction:column;gap:5px}
  .ot-chat-line{display:flex;gap:8px}.ot-chat-time{color:#d9b25f99;flex:none;font-variant-numeric:tabular-nums}
  .ot-chat-form{display:flex;gap:6px;padding:6px;border-top:1px solid #ffffff14}
  .ot-chat-form input{flex:1;min-height:36px}
  .ot-chat-form button{min-height:36px}
  #otError{text-align:center;min-height:18px;color:#ff9da3;font-size:13px}
  @media(max-width:700px){
    .ot-felt{border-radius:16px;min-height:0;display:flex;flex-wrap:wrap;align-content:flex-start;justify-content:center;gap:8px;padding:10px;border-width:10px}
    .ot-dealer{position:static;width:100%}
    .ot-seat{position:static;transform:none;width:47%;min-width:0}
    .ot-card{width:36px;height:52px;font-size:12px;margin-left:-14px}
    .ot-hand{padding-left:14px;min-height:48px}
    .ot-chat{max-height:140px}
  }`;
  document.head.append(style);

  const view = document.createElement('div');
  view.id = 'otable';
  view.hidden = true;
  $('onlinePanel').append(view);

  // Public tables lobby
  const lobby = document.createElement('div');
  lobby.className = 'online-card';
  lobby.style.marginTop = '12px';
  lobby.innerHTML = '<h3>Public tables</h3><button id="otPublic" class="go">Open a public table</button><div id="otList">No public tables yet. Open one.</div>';
  $('onlineGame').insertBefore(lobby, $('onlineGame').children[1]);
  $('otPublic').onclick = () => onlineSend('create', { public: true });
  $('onlineCreate').textContent = 'Create private room';
  $('onlineTable').closest('.online-card').hidden = true;

  let bet = 25, clock = null, chatLog = [];
  let ads = null;

  // Ads (unchanged behaviour)
  const adRow = document.createElement('div');
  adRow.className = 'online-row';
  $('onlineProfile').after(adRow);
  const adBox = document.createElement('div');
  adBox.id = 'applixir-ad-container';
  adBox.style.cssText = 'position:relative;z-index:1000';
  document.body.append(adBox);
  const CONSENT = 'blackj_ad_consent';
  const agreed = () => { try { return localStorage.getItem(CONSENT) === '1'; } catch { return false; } };
  function loadAdSdk() {
    if ($('applixirSdk')) return;
    const s = document.createElement('script');
    s.id = 'applixirSdk';
    s.src = 'https://cdn.applixir.com/applixir.app.v6.1.0.js';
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
  $('onlineRegister').onclick = () => $('otAdult').checked ? onlineSend('register', { ...onlineCredentials('Reg'), adult: true }) : onlineStatus('Please confirm that you are 18 or older.', true);
  $('onlineLogout').insertAdjacentHTML('afterend', '<button id="otDelete">Delete account</button>');
  $('otDelete').onclick = e => {
    if (e.target.dataset.sure) return onlineSend('delete');
    e.target.dataset.sure = 1;
    e.target.textContent = 'Click again to delete for good';
    setTimeout(() => { delete e.target.dataset.sure; e.target.textContent = 'Delete account'; }, 4000);
  };

  const esc = escapeOnline;

  function list(tables) {
    $('otList').innerHTML = tables.length
      ? tables.map(t => `<div class="online-player"><div><strong>${t.players.map(esc).join(', ')}</strong><br>${t.players.length}/6 seats · ${t.playing ? 'round in progress' : 'taking bets'}</div><button data-join="${esc(t.code)}" ${t.players.length >= 6 ? 'disabled' : ''}>${t.players.length >= 6 ? 'Full' : 'Join'}</button></div>`).join('')
      : 'No public tables yet. Open one.';
    $('otList').querySelectorAll('[data-join]').forEach(b => b.onclick = () => onlineSend('join', { code: b.dataset.join }));
  }

  // Patch connection for tables + chat + ads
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
        if (m.type === 'left') { onlineRoom = null; chatLog = []; renderOnlineRoom(); onlineSend('tables'); }
        if (m.type === 'chat') {
          chatLog.push({ time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), name: m.name, text: m.text });
          if (chatLog.length > 80) chatLog.shift();
          renderOnlineRoom();
        }
        if (m.type === 'room') {
          // keep chat across room updates
          renderOnlineRoom();
        }
      });
      onlineSocket.addEventListener('close', () => {
        onlineRoom = null;
        renderOnlineRoom();
        onlineStatus('Disconnected. Reopen Online multiplayer to reconnect.', true);
      });
    }
  };

  const status = onlineStatus;
  onlineStatus = function (text, isError) {
    status(text, isError);
    const n = $('otError');
    if (n && isError) n.textContent = text;
  };

  function cardHtml(c) {
    if (c?.hidden) return '<span class="ot-card back"></span>';
    const red = '♥♦'.includes(c.s);
    return `<span class="ot-card ${red ? 'red' : ''}">${esc(c.r)}<br>${esc(c.s)}</span>`;
  }

  function copyCode(code) {
    navigator.clipboard?.writeText(code).then(
      () => onlineStatus('Room code copied.'),
      () => onlineStatus('Could not copy — select the code manually.', true)
    );
  }

  renderOnlineRoom = function () {
    const r = onlineRoom;
    clearInterval(clock);
    view.hidden = !r;
    if (!r) { view.innerHTML = ''; return; }

    const me = r.players.find(p => p.userId === onlineUserId);
    const open = r.phase === 'lobby' || r.phase === 'settled';
    const mine = r.phase === 'play' && r.currentUserId === onlineUserId;
    const isHost = !!r.host;
    const n = r.players.length;

    // Seat positions (arc on desktop)
    const seats = r.players.map((p, i) => {
      const x = n === 1 ? 50 : 12 + 76 * i / Math.max(1, n - 1);
      const y = 64 - Math.pow((x - 50) / 42, 2) * 18;
      const hands = (p.hands || []).map((h, k) => {
        const active = p.userId === r.currentUserId && k === (r.currentHand || 0);
        const res = h.result
          ? `<div class="ot-result ${h.result.net > 0 ? 'win' : h.result.net < 0 ? 'loss' : 'push'}">${esc(h.result.label)} ${h.result.net >= 0 ? '+' : ''}${Number(h.result.net).toFixed(2)}</div>`
          : '';
        return `<div class="ot-hand">${(h.cards || []).map(cardHtml).join('')}</div>
                <div>${h.total}${h.soft && h.total < 21 ? ' soft' : ''}${active ? ' · playing' : ''}</div>${res}`;
      }).join('') || '<div class="ot-hand"></div>';

      return `<div class="ot-seat ${p.userId === r.currentUserId ? 'turn' : ''} ${p === me ? 'me' : ''} ${p.online ? '' : 'offline'}"
                  style="left:${x}%;top:${y - 16}%">
        ${hands}
        <div class="name">${esc(p.name)}${p.userId === r.hostId ? ' 👑' : ''}</div>
        <div class="meta">${Number(p.bankroll).toFixed(0)} · ${p.bet ? 'Bet ' + p.bet : p.sitting ? 'Sitting out' : 'No bet'}${p.nextBet != null ? ' → ' + p.nextBet : ''}${p.online ? '' : ' · offline'}</div>
      </div>`;
    }).join('');

    // Action bar
    let bar = '';
    if (me) {
      if (open) {
        bar = `<input id="otBet" type="number" min="1" max="${me.bankroll}" value="${Math.min(bet, me.bankroll || 1)}" aria-label="Your bet">
               <button id="otSet" class="go">Place bet</button>
               ${!me.sitting ? '<button id="otSit">Sit out</button>' : '<button id="otSit">Rejoin betting</button>'}`;
      }
      if (mine) {
        const h = me.hands[r.currentHand];
        const two = h && h.cards.length === 2;
        const val = c => c.r === 'A' ? 11 : ['J', 'Q', 'K'].includes(c.r) ? 10 : +c.r;
        const can = {
          hit: true,
          stand: true,
          double: two && me.bankroll >= h.bet,
          split: two && me.hands.length < 4 && me.bankroll >= h.bet && val(h.cards[0]) === val(h.cards[1]),
          surrender: two && me.hands.length === 1
        };
        bar += Object.keys(can).filter(a => can[a]).map(a =>
          `<button data-act="${a}" class="go">${a[0].toUpperCase() + a.slice(1)}</button>`
        ).join('');
      }
    }

    // Host controls
    let hostBar = '';
    if (isHost) {
      const canForce = open && r.players.filter(p => p.online && p.bet > 0).length >= 2;
      hostBar = `<div class="ot-host">
        <button id="otForce" ${canForce ? '' : 'disabled'} class="go">Force deal</button>
        ${r.players.filter(p => p.userId !== onlineUserId).map(p =>
          `<button data-kick="${esc(p.userId)}">Kick ${esc(p.name)}</button>`
        ).join('')}
        ${r.players.filter(p => p.userId !== onlineUserId && p.online).map(p =>
          `<button data-transfer="${esc(p.userId)}">Make ${esc(p.name)} host</button>`
        ).join('')}
      </div>`;
    }

    // Timer bar
    const totalMs = r.turnMs || r.dealMs || 0;
    const timerHtml = totalMs
      ? `<div class="ot-timer"><i id="otTimerBar" style="transform:scaleX(1)"></i></div>`
      : '';

    // Chat
    const chatHtml = `
      <div class="ot-chat">
        <div class="ot-chat-log" id="otChatLog">${chatLog.map(l =>
          `<div class="ot-chat-line"><span class="ot-chat-time">${esc(l.time)}</span><span><strong>${esc(l.name)}</strong>: ${esc(l.text)}</span></div>`
        ).join('')}</div>
        <form class="ot-chat-form" id="otChatForm">
          <input id="otChatInput" maxlength="120" placeholder="Table chat…" autocomplete="off">
          <button type="submit" class="go">Send</button>
        </form>
      </div>`;

    view.innerHTML = `
      <div class="ot-top">
        <div class="ot-top-left">
          <strong>${r.isPublic ? 'Public table' : 'Private room'}</strong>
          <span class="ot-code">${esc(r.code)}</span>
          <button id="otCopy" type="button">Copy code</button>
          <span id="otClock" style="color:#f0d48b;font-weight:600"></span>
        </div>
        <div class="ot-top-right">
          <button data-send="leave">Leave table</button>
        </div>
      </div>
      <div class="ot-felt">
        <div class="ot-dealer">
          <strong>Dealer ${r.dealer.length ? r.dealerTotal : ''}</strong>
          <div class="ot-hand">${(r.dealer || []).map(cardHtml).join('')}</div>
          <div class="ot-note">${esc(r.note || '')}</div>
        </div>
        ${seats}
      </div>
      ${timerHtml}
      <div>
        <div class="ot-bar">${bar}</div>
        ${hostBar}
        <div id="otError" role="status"></div>
      </div>
      ${chatHtml}`;

    // Wire controls
    if ($('otBet')) {
      $('otBet').oninput = e => bet = +e.target.value;
      $('otSet').onclick = () => onlineSend('bet', { amount: +$('otBet').value });
      if ($('otSit')) $('otSit').onclick = () => onlineSend('bet', { amount: me.sitting ? Math.min(bet, me.bankroll) || 25 : 0 });
    }
    view.querySelectorAll('[data-send]').forEach(b => b.onclick = () => onlineSend(b.dataset.send));
    view.querySelectorAll('[data-act]').forEach(b => b.onclick = () => onlineSend('action', { action: b.dataset.act }));
    $('otCopy').onclick = () => copyCode(r.code);
    if ($('otForce')) $('otForce').onclick = () => onlineSend('forceDeal');
    view.querySelectorAll('[data-kick]').forEach(b => b.onclick = () => onlineSend('kick', { userId: b.dataset.kick }));
    view.querySelectorAll('[data-transfer]').forEach(b => b.onclick = () => onlineSend('transferHost', { userId: b.dataset.transfer }));

    const form = $('otChatForm');
    if (form) {
      form.onsubmit = e => {
        e.preventDefault();
        const input = $('otChatInput');
        const text = (input.value || '').trim();
        if (!text) return;
        onlineSend('chat', { text });
        input.value = '';
      };
      const log = $('otChatLog');
      if (log) log.scrollTop = log.scrollHeight;
    }

    // Live timer
    const end = Date.now() + totalMs;
    const tick = () => {
      const left = Math.max(0, end - Date.now());
      const s = Math.ceil(left / 1000);
      const el = $('otClock');
      if (!el) return;
      if (r.turnMs) el.textContent = mine ? `Your turn · ${s}s` : `Turn · ${s}s`;
      else if (r.dealMs) el.textContent = (me && !me.bet && !me.sitting) ? `Place bet · ${s}s` : `Dealing in ${s}s`;
      else el.textContent = open
        ? (r.players.some(p => p.bet) ? 'Waiting for bets…' : 'Place your bets')
        : '';
      const barEl = $('otTimerBar');
      if (barEl && totalMs) barEl.style.transform = `scaleX(${left / totalMs})`;
    };
    tick();
    clock = setInterval(tick, 250);
  };
})();
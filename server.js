 // --- chat ---
  if (msg.type === 'chat') {
    const r = getRoom(ws); if (!r) return;
    const p = playerFor(r, ws); if (!p) return;
    const text = String(msg.text || '').trim().slice(0, 120);
    if (!text) return;
    for (const pl of r.players) {
      if (pl.ws) send(pl.ws, 'chat', { name: p.name, text });
    }
    return;
  }

  // --- host: force deal ---
  if (msg.type === 'forceDeal') {
    const r = getRoom(ws); if (!r) return;
    if (r.hostId !== ws.user.id) return sendError(ws, 'Only the host can force the deal.');
    if (busyRound(r)) return sendError(ws, 'A round is already in progress.');
    try { startRound(r); } catch (e) { return sendError(ws, e.message); }
    return;
  }

  // --- host: kick ---
  if (msg.type === 'kick') {
    const r = getRoom(ws); if (!r) return;
    if (r.hostId !== ws.user.id) return sendError(ws, 'Only the host can kick players.');
    const targetId = String(msg.userId || '');
    if (targetId === String(ws.user.id)) return sendError(ws, 'You cannot kick yourself.');
    const target = r.players.find(p => p.userId === targetId);
    if (!target) return sendError(ws, 'Player not found.');
    if (busyRound(r) && target.hands.length) return sendError(ws, 'Cannot kick a player mid-hand.');
    // remove like leave
    if (target.ws) {
      target.ws.roomCode = null;
      send(target.ws, 'left');
      sendError(target.ws, 'You were kicked by the host.');
    }
    r.players = r.players.filter(p => p.userId !== targetId);
    if (!r.players.length) { destroy(r); pushTables(); return; }
    if (r.hostId === targetId) r.hostId = r.players[0].userId;
    broadcast(r);
    return;
  }

  // --- host: transfer host ---
  if (msg.type === 'transferHost') {
    const r = getRoom(ws); if (!r) return;
    if (r.hostId !== ws.user.id) return sendError(ws, 'Only the host can transfer host.');
    const targetId = String(msg.userId || '');
    const target = r.players.find(p => p.userId === targetId && p.ws);
    if (!target) return sendError(ws, 'Player not found or offline.');
    r.hostId = targetId;
    r.note = `${target.name} is now the host.`;
    broadcast(r);
    return;
  }
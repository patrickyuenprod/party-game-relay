const WebSocket = require('ws');
const PORT = process.env.PORT || 8080;
const wss = new WebSocket.Server({ port: PORT });

const rooms = {};

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms[code] ? generateCode() : code;
}

function broadcastRoom(roomCode, data, excludeId = null) {
  const room = rooms[roomCode];
  if (!room) return;
  const msg = JSON.stringify(data);
  for (const [id, ws] of Object.entries(room.players)) {
    if (id !== excludeId && ws.readyState === WebSocket.OPEN) ws.send(msg);
  }
}

function getPlayerList(roomCode) {
  const room = rooms[roomCode];
  if (!room) return [];
  return Object.entries(room.names).map(([id, name]) => ({ id, name }));
}

wss.on('connection', (ws) => {
  let playerId = null;
  let playerRoom = null;

  ws.on('message', (raw) => {
    let data;
    try { data = JSON.parse(raw); } catch { return; }

    switch (data.type) {
      case 'create_room': {
        if (playerRoom) { ws.send(JSON.stringify({ type: 'error', message: 'Already in a room' })); return; }
        playerId = data.player;
        const code = generateCode();
        playerRoom = code;
        rooms[code] = { host: playerId, players: { [playerId]: ws }, names: { [playerId]: data.name || playerId } };
        ws.send(JSON.stringify({ type: 'room_created', room: code, host: playerId }));
        break;
      }
      case 'join_room': {
        if (playerRoom) { ws.send(JSON.stringify({ type: 'error', message: 'Already in a room' })); return; }
        const code = data.room;
        if (!rooms[code]) { ws.send(JSON.stringify({ type: 'error', message: 'Room not found' })); return; }
        playerId = data.player;
        playerRoom = code;
        rooms[code].players[playerId] = ws;
        rooms[code].names[playerId] = data.name || playerId;
        const list = getPlayerList(code);
        ws.send(JSON.stringify({ type: 'room_joined', room: code, players: list, host: rooms[code].host }));
        broadcastRoom(code, { type: 'players_updated', players: list, host: rooms[code].host }, playerId);
        break;
      }
      case 'broadcast': {
        if (!playerRoom) return;
        broadcastRoom(playerRoom, { ...data, player: playerId });
        break;
      }
      case 'private': {
        if (!playerRoom || !data.to) return;
        const target = rooms[playerRoom]?.players[data.to];
        if (target?.readyState === WebSocket.OPEN) target.send(JSON.stringify({ ...data, player: playerId }));
        break;
      }
    }
  });

  ws.on('close', () => {
    if (!playerRoom || !playerId || !rooms[playerRoom]) return;
    delete rooms[playerRoom].players[playerId];
    delete rooms[playerRoom].names[playerId];
    const remaining = Object.keys(rooms[playerRoom].players);
    if (remaining.length === 0) { delete rooms[playerRoom]; return; }
    if (rooms[playerRoom].host === playerId) {
      rooms[playerRoom].host = remaining[0];
      broadcastRoom(playerRoom, { type: 'host_changed', host: remaining[0] });
    }
    broadcastRoom(playerRoom, { type: 'players_updated', players: getPlayerList(playerRoom), host: rooms[playerRoom].host });
  });
});

console.log(`Relay server listening on port ${PORT}`);

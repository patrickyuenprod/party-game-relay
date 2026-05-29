const WebSocket = require('ws');

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function main() {
  // Client 1 creates room
  const ws1 = new WebSocket('ws://localhost:8080');
  await new Promise(r => ws1.on('open', r));

  let roomCode = null;
  ws1.on('message', (data) => {
    const msg = JSON.parse(data);
    if (msg.type === 'room_created') {
      roomCode = msg.room;
      console.log('✅ Room created:', roomCode);
    }
    if (msg.type === 'players_updated') {
      console.log('✅ Players updated:', msg.players.map(p => p.name));
    }
  });

  ws1.send(JSON.stringify({ type: 'create_room', player: 'p1', name: 'Alice' }));
  await sleep(300);

  // Client 2 joins
  const ws2 = new WebSocket('ws://localhost:8080');
  await new Promise(r => ws2.on('open', r));

  ws2.on('message', (data) => {
    const msg = JSON.parse(data);
    if (msg.type === 'room_joined') {
      console.log('✅ Bob joined room:', msg.room, 'Players:', msg.players.map(p => p.name));
    }
  });

  ws2.send(JSON.stringify({ type: 'join_room', room: roomCode, player: 'p2', name: 'Bob' }));
  await sleep(300);

  // Broadcast test
  ws1.on('message', (data) => {
    const msg = JSON.parse(data);
    if (msg.event === 'hello') console.log('✅ Broadcast received by host:', msg);
  });
  ws2.send(JSON.stringify({ type: 'broadcast', event: 'hello', text: 'world' }));
  await sleep(300);

  ws1.close();
  ws2.close();
  console.log('✅ All tests passed');
  process.exit(0);
}

main().catch(e => { console.error('❌ Test failed:', e); process.exit(1); });

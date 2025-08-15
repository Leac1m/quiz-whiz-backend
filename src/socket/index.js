const HostHandlers = require('./handlers/hostHandlers');
const PlayerHandlers = require('./handlers/playerHandlers');
const { authenticateSocket } = require('../middleware/auth');
const RoomManager = require('../utils/roomManager');

const games = new Map();

function initializeSocketHandlers(io) {
  // Create room manager instance
  const roomManager = new RoomManager(io);

  // Host namespace with authentication
  const hostNamespace = io.of('/host');
  hostNamespace.use(authenticateSocket);
  
  hostNamespace.on('connection', (socket) => {
    console.log('Authenticated host connected:', socket.id, socket.user);

    // Pass room manager to handlers
    socket.on('host:init_game', (data) => HostHandlers.initGame(socket, data, games, roomManager));
    socket.on('host:start_game', (data) => HostHandlers.startGame(socket, data, games, roomManager));
    socket.on('host:next_question', (data) => HostHandlers.nextQuestion(socket, data, games, roomManager));
    socket.on('host:reveal_answer', (data) => HostHandlers.revealAnswer(socket, data, games, roomManager));

    socket.on('disconnect', () => {
      console.log('Host disconnected:', socket.id);
      roomManager.leaveAllRooms(socket);
    });
  });

  // Player namespace (no auth required)
  const playerNamespace = io.of('/player');
  
  playerNamespace.on('connection', (socket) => {
    console.log('Player connected:', socket.id);

    socket.on('player:join', (data) => PlayerHandlers.joinGame(socket, data, roomManager));
    socket.on('player:answer', (data) => PlayerHandlers.submitAnswer(socket, data, roomManager));

    socket.on('disconnect', () => {
      console.log('Player disconnected:', socket.id);
      roomManager.leaveAllRooms(socket);
    });
  });

  // global.games = games;
  // global.roomManager = roomManager; // Make available globally if needed
}

module.exports = { initializeSocketHandlers };
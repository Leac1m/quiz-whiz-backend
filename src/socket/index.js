const HostHandlers = require('./handlers/hostHandlers');
const PlayerHandlers = require('./handlers/playerHandlers');
const { authenticateSocket } = require('../middleware/auth');

const games = new Map();

function initializeSocketHandlers(io) {
  // Host namespace with authentication
  const hostNamespace = io.of('/host');
  hostNamespace.use(authenticateSocket);
  
  hostNamespace.on('connection', (socket) => {
    console.log('Authenticated host connected:', socket.id, socket.user);

    socket.on('host:init_game', (data) => HostHandlers.initGame(socket, data, games, hostNamespace));
    socket.on('host:start_game', (data) => HostHandlers.startGame(socket, data, games, hostNamespace));
    socket.on('host:next_question', (data) => HostHandlers.nextQuestion(socket, data, games, hostNamespace));
    socket.on('host:reveal_answer', (data) => HostHandlers.revealAnswer(socket, data, games, hostNamespace));

    socket.on('disconnect', () => {
      console.log('Host disconnected:', socket.id);
    });
  });

  // Player namespace (no auth required)
  const playerNamespace = io.of('/player');
  
  playerNamespace.on('connection', (socket) => {
    console.log('Player connected:', socket.id);

    socket.on('player:join', (data) => PlayerHandlers.joinGame(socket, data, playerNamespace));
    socket.on('player:answer', (data) => PlayerHandlers.submitAnswer(socket, data, playerNamespace));

    socket.on('disconnect', () => {
      console.log('Player disconnected:', socket.id);
    });
  });

  global.games = games;
}

module.exports = { initializeSocketHandlers };
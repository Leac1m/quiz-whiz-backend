const HostHandlers = require('./handlers/hostHandlers');
const PlayerHandlers = require('./handlers/playerHandlers');

// Store active games in memory
const games = new Map();

function initializeSocketHandlers(io) {
  io.on('connection', (socket) => {
    console.log('New client connected:', socket.id);

    // Host events
    socket.on('host:create_game', (data) => HostHandlers.createGame(socket, data, games));
    socket.on('host:start_game', (data) => HostHandlers.startGame(socket, data, games));
    socket.on('host:next_question', (data) => HostHandlers.nextQuestion(socket, data, games));
    socket.on('host:reveal_answer', (data) => HostHandlers.revealAnswer(socket, data, games));

    // Player events
    socket.on('player:join', (data) => PlayerHandlers.joinGame(socket, data));
    socket.on('player:answer', (data) => PlayerHandlers.submitAnswer(socket, data));

    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
    });
  });

  // Make games map available globally for health checks
  global.games = games;
}

module.exports = { initializeSocketHandlers };
const HostHandlers = require('./handlers/hostHandlers');
const PlayerHandlers = require('./handlers/playerHandlers');

const games = new Map();

function initializeSocketHandlers(io) {
  io.on('connection', (socket) => {
    console.log('New client connected:', socket.id);

    // Pass io to handlers
    socket.on('host:init_game', (data) => HostHandlers.initGame(socket, data, games, io));
    socket.on('host:start_game', (data) => HostHandlers.startGame(socket, data, games, io));
    socket.on('host:next_question', (data) => HostHandlers.nextQuestion(socket, data, games, io));
    socket.on('host:reveal_answer', (data) => HostHandlers.revealAnswer(socket, data, games, io));

    socket.on('player:join', (data) => PlayerHandlers.joinGame(socket, data, io));
    socket.on('player:answer', (data) => PlayerHandlers.submitAnswer(socket, data, io));

    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
    });
  });

  global.games = games;
}

module.exports = { initializeSocketHandlers };
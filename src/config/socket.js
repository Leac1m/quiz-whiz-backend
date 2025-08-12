// Socket.io configuration

const socketIo = require('socket.io');
const { initializeSocketHandlers } = require('../socket');

let io;

function initializeSocket(server) {
  io = socketIo(server, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  initializeSocketHandlers(io);
  
  return io;
}

function getIO() {
  if (!io) {
    throw new Error('Socket.io not initialized');
  }
  return io;
}

module.exports = { initializeSocket, getIO };
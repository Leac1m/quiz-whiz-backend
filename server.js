// server.js
const http = require('http');
const app = require('./src/config/app');
const { db, closeDatabase } = require('./src/config/database');
const { initializeSocket } = require('./src/config/socket');
const { scheduleCleanup } = require('./src/utils/cleanup');

// Create HTTP server
const server = http.createServer(app);

// Initialize Socket.io
initializeSocket(server);

// Schedule cleanup job
scheduleCleanup();

// Start server
const PORT = process.env.PORT || 3001;
const HOST = process.env.HOST || '0.0.0.0';

server.listen(PORT, HOST, () => {
  console.log(`QuizWhiz Backend running on ${HOST}:${PORT}`);
  console.log(`Access the API at http://${HOST}:${PORT}`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down server...');
  closeDatabase();
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

module.exports = { app, server, db };
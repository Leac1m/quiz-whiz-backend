// server.js
const http = require('http');
const app = require('./src/config/app');
const { prisma } = require('./src/config/database');
const { initializeSocket } = require('./src/config/socket');
const { scheduleCleanup } = require('./src/utils/cleanup');

// Create HTTP server
const server = http.createServer(app);

// Initialize Socket.io
initializeSocket(server);

// Schedule cleanup job
scheduleCleanup();

// Start server
const PORT = process.env.PORT || 3001; // Render will provide PORT
const HOST = process.env.HOST || '0.0.0.0';

server.listen(PORT, HOST, () => {
  console.log(`QuizWhiz Backend running on ${HOST}:${PORT}`);
  console.log(`Access the API at http://${HOST}:${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\nShutting down server...');
  
  try {
    // Properly disconnect Prisma
    await prisma.$disconnect();
    console.log('Database disconnected');
  } catch (error) {
    console.error('Error closing database:', error);
  }
  
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

// Handle process termination (Render sends SIGTERM)
process.on('SIGTERM', async () => {
  console.log('\nReceived SIGTERM, shutting down gracefully...');
  
  try {
    await prisma.$disconnect();
    console.log('Database disconnected');
  } catch (error) {
    console.error('Error closing database:', error);
  }
  
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (error) => {
  console.error('Unhandled Rejection:', error);
  process.exit(1);
});

module.exports = { app, server, prisma };
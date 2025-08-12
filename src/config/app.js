const express = require('express');
const cors = require('cors');
const routes = require('../routes');

const app = express();

// Middleware configuration
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

// Mount all routes
app.use(routes);

// Error handling middleware
app.use((error, req, res, next) => {
  console.error('Error:', error);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
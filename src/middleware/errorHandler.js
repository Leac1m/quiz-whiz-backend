const { GameError, ValidationError, AuthorizationError } = require('../utils/errors');

// Error handling middleware
function errorHandler(err, req, res, next) {
  console.error('Error:', err);

  if (err instanceof ValidationError) {
    return res.status(400).json({ error: err.message });
  }

  if (err instanceof AuthorizationError) {
    return res.status(401).json({ error: err.message });
  }

  if (err instanceof GameError) {
    return res.status(err.status).json({ error: err.message });
  }

  // Default server error
  res.status(500).json({ error: 'Internal server error' });
}

module.exports = errorHandler;
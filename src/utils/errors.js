class GameError extends Error {
  constructor(message, status = 500) {
    super(message);
    this.name = 'GameError';
    this.status = status;
  }
}

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.status = 400;
  }
}

class AuthorizationError extends Error {
  constructor(message = 'Unauthorized') {
    super(message);
    this.name = 'AuthorizationError';
    this.status = 401;
  }
}

module.exports = {
  GameError,
  ValidationError,
  AuthorizationError
};
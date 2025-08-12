const { ValidationError } = require('../utils/errors');

/**
 * Validate request body against a schema
 */
function validateRequest(schema) {
  return (req, res, next) => {
    try {
      if (typeof schema === 'function') {
        schema(req.body);
      } else {
        // Add your preferred validation library here if needed
        if (!req.body) {
          throw new ValidationError('Request body is required');
        }
      }
      next();
    } catch (error) {
      next(new ValidationError(error.message));
    }
  };
}

// Common validation middlewares
const validateQuizRequest = validateRequest((body) => {
  const { title, questions } = body;
  
  if (!title?.trim()) {
    throw new ValidationError('Quiz title is required');
  }
  
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new ValidationError('Quiz must have at least one question');
  }
});

const validatePlayerRequest = validateRequest((body) => {
  const { name } = body;
  
  if (!name?.trim()) {
    throw new ValidationError('Player name is required');
  }
  
  if (name.length > 20) {
    throw new ValidationError('Player name must be 20 characters or less');
  }
});

module.exports = {
  validateRequest,
  validateQuizRequest,
  validatePlayerRequest
};
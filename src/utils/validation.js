/**
 * Validate quiz data
 */
function validateQuiz(data) {
  const { title, questions } = data;
  
  if (!title) {
    throw new Error('Quiz title is required');
  }
  
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error('Quiz must have at least one question');
  }
  
  questions.forEach((question, index) => {
    if (!question.text) {
      throw new Error(`Question ${index + 1} must have text`);
    }
    if (!Array.isArray(question.options) || question.options.length < 2) {
      throw new Error(`Question ${index + 1} must have at least 2 options`);
    }
    if (!question.correctAnswer) {
      throw new Error(`Question ${index + 1} must have a correct answer`);
    }
  });
  
  return true;
}

/**
 * Validate player data
 */
function validatePlayer(data) {
  const { name } = data;
  
  if (!name || name.trim().length === 0) {
    throw new Error('Player name is required');
  }
  
  if (name.length > 20) {
    throw new Error('Player name must be 20 characters or less');
  }
  
  return true;
}

module.exports = {
  validateQuiz,
  validatePlayer
};
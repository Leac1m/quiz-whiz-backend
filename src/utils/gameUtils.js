const { prisma } = require('../config/database');

/**
 * Get all players for a specific game
 */
async function getGamePlayers(gameId) {
  const players = await prisma.player.findMany({
    where: { gameId },
    orderBy: { score: 'desc' }
  });
  if (!players) return []
  
  return players.map(player => ({
    ...player,
    answers: JSON.parse(player.answers)
  }));
}

/**
 * Start a countdown timer for the current question
 */
function startQuestionTimer(gameId, duration, io, revealAnswer = () => {}) {
  let timeLeft = duration;
  
  const timer = setInterval(() => {
    io.to(`game:${gameId}`).emit('game:time', { secondsLeft: timeLeft });
    timeLeft--;
    
    if (timeLeft < 0) {
      revealAnswer();
      clearInterval(timer);
    }
  }, 1000);

  return timer;
}

/**
 * stop a countdown timer 
 */
function stopQuestionTimer(timer) {
  clearInterval(timer);
}

/**
 * Calculate player score based on answer time and correctness
 */
function calculateScore(question, timeTaken, isCorrect) {
  if (!isCorrect) return 0;
  
  const basePoints = question.points || 1000;
  const timeBonus = Math.max(0, (question.time - timeTaken) / question.time * 500);
  return Math.round(basePoints + timeBonus);
}

module.exports = {
  getGamePlayers,
  startQuestionTimer,
  stopQuestionTimer,
  calculateScore
};
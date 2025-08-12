const { prisma } = require('../config/database');
const { getIO } = require('../config/socket');

/**
 * Get all players for a specific game
 */
async function getGamePlayers(gameId) {
  const players = await prisma.player.findMany({
    where: { gameId },
    orderBy: { score: 'desc' }
  });
  
  return players.map(player => ({
    ...player,
    answers: JSON.parse(player.answers)
  }));
}

/**
 * Start a countdown timer for the current question
 */
function startQuestionTimer(gameId, duration) {
  let timeLeft = duration;
  const io = getIO();
  
  const timer = setInterval(() => {
    io.to(`game:${gameId}`).emit('game:time', { secondsLeft: timeLeft });
    timeLeft--;
    
    if (timeLeft < 0) {
      clearInterval(timer);
    }
  }, 1000);

  return timer;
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
  calculateScore
};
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
function startQuestionTimer(game, duration, roomManager, revealAnswer = () => {}) {
  clearInterval(game.timer);
  game.timeLeft = duration;
  
  game.timer = setInterval(() => {
    roomManager.broadcastToGame(game.id, 'game:time', { secondsLeft: game.timeLeft });
    game.timeLeft--;
    
    if (game.timeLeft < 0) {
      revealAnswer();
      clearInterval(game.timer);
    }
  }, 1000);
}

/**
 * stop a countdown timer 
 */
function stopQuestionTimer(game) {
  clearInterval(game.timer);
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
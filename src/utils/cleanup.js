const { prisma } = require('../config/database');

/**
 * Clean up old game sessions and orphaned players
 */
async function cleanupOldGames() {
  try {
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    
    // Delete old game sessions and their related players
    await prisma.gameSession.deleteMany({
      where: {
        status: 'finished',
        startedAt: {
          lt: oneDayAgo
        }
      }
    });
    
    console.log('Cleaned up old games');
  } catch (error) {
    console.error('Error cleaning up old games:', error);
  }
}

/**
 * Schedule cleanup to run daily
 */
function scheduleCleanup(interval = 24 * 60 * 60 * 1000) {
  setInterval(cleanupOldGames, interval);
}

module.exports = {
  cleanupOldGames,
  scheduleCleanup
};
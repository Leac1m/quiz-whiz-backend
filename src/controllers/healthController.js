const { getIO } = require('../config/socket');

class HealthController {
  static async check(req, res) {
    const io = getIO();
    const activeGames = global.games ? global.games.size : 0;
    const totalConnections = io.engine.clientsCount;
    
    res.json({
      status: 'healthy',
      activeGames,
      totalConnections,
      timestamp: new Date().toISOString()
    });
  }
}

module.exports = HealthController;
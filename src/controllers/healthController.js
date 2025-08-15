
class HealthController {
  static async check(req, res) {
    // const activeGames = global.games ? global.games.size : 0;
    // const totalConnections = io.engine.clientsCount;
    
    // res.json({
    //   status: 'healthy',
    //   activeGames,
    //   totalConnections,
    //   timestamp: new Date().toISOString()
    // });

    res.status(200).send('ok');
  }
}

module.exports = HealthController;
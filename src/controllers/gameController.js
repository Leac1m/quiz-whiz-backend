// Game Management API endpoints

const prisma = require('../config/database');
const { generateId, generatePin } = require('../utils/generators');
const { getIO } = require('../config/socket');

class GameController {
  static async create(req, res) {
    try {
      const { quizId } = req.body;
      const gameId = generateId();
      let pin;
      let attempts = 0;
      let game;
      
      // Generate unique PIN with Prisma
      while (attempts < 10) {
        try {
          pin = generatePin();
          game = await prisma.gameSession.create({
            data: {
              id: gameId,
              quizId,
              pin,
              status: 'lobby'
            }
          });
          break;
        } catch (err) {
          if (err.code === 'P2002') { // Prisma unique constraint violation
            attempts++;
            continue;
          }
          throw err;
        }
      }
      
      if (!game) {
        return res.status(500).json({ error: 'Unable to generate unique PIN' });
      }
      
      res.json({ gameId: game.id, pin: game.pin });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  static async join(req, res) {
    try {
      const { pin, name } = req.body;
      const io = getIO();
      
      // Find game session with Prisma
      const game = await prisma.gameSession.findFirst({
        where: {
          pin,
          status: 'lobby'
        }
      });
      
      if (!game) {
        return res.status(404).json({ error: 'Game not found or already started' });
      }
      
      const playerId = generateId();
      
      try {
        // Create player with Prisma
        const player = await prisma.player.create({
          data: {
            id: playerId,
            name,
            gameId: game.id,
            score: 0,
            answers: '[]'
          }
        });
        
        // Get updated player list
        const players = await prisma.player.findMany({
          where: { gameId: game.id },
          orderBy: { score: 'desc' }
        });
        
        // Emit lobby update
        io.to(`game:${game.id}`).emit('game:lobby_update', {
          players: players.map(p => ({
            ...p,
            answers: JSON.parse(p.answers)
          }))
        });
        
        res.json({ playerId: player.id, gameId: game.id });
      } catch (err) {
        if (err.code === 'P2002') {
          return res.status(400).json({ error: 'Name already taken' });
        }
        throw err;
      }
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  static async getLeaderboard(req, res) {
    try {
      const { id: gameId } = req.params;
      
      const players = await prisma.player.findMany({
        where: { gameId },
        orderBy: { score: 'desc' }
      });
      
      res.json({
        players: players.map(player => ({
          ...player,
          answers: JSON.parse(player.answers)
        }))
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  static async updateGameStatus(req, res) {
    try {
      const { gameId } = req.params;
      const { status } = req.body;
      
      const game = await prisma.gameSession.update({
        where: { id: gameId },
        data: { 
          status,
          ...(status === 'active' ? { startedAt: new Date() } : {})
        }
      });
      
      res.json(game);
    } catch (error) {
      if (error.code === 'P2025') {
        return res.status(404).json({ error: 'Game not found' });
      }
      res.status(500).json({ error: error.message });
    }
  }

  static async getCurrentGame(req, res) {
    try {
      const { gameId } = req.params;
      
      const game = await prisma.gameSession.findUnique({
        where: { id: gameId },
        include: {
          quiz: true,
          players: {
            orderBy: { score: 'desc' }
          }
        }
      });
      
      if (!game) {
        return res.status(404).json({ error: 'Game not found' });
      }
      
      res.json({
        ...game,
        quiz: {
          ...game.quiz,
          questions: JSON.parse(game.quiz.questions),
          categories: JSON.parse(game.quiz.categories)
        },
        players: game.players.map(player => ({
          ...player,
          answers: JSON.parse(player.answers)
        }))
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = GameController;
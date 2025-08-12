const { db } = require('../../config/database');
const { getGamePlayers } = require('../../utils/gameUtils');
const { getIO } = require('../../config/socket');
const { generateId } = require('../../utils/generators');

class PlayerHandlers {
  static async joinGame(socket, data) {
    try {
      const { pin, name } = data;
      
      const gameStmt = db.prepare('SELECT * FROM game_sessions WHERE pin = ? AND status = "lobby"');
      const gameSession = gameStmt.get(pin);
      
      if (!gameSession) {
        return socket.emit('game:error', { message: 'Game not found or already started' });
      }
      
      const playerId = generateId();
      const playerStmt = db.prepare(`
        INSERT INTO players (id, gameId, name)
        VALUES (?, ?, ?)
      `);
      
      try {
        playerStmt.run(playerId, gameSession.id, name);
        
        socket.join(`game:${gameSession.id}`);
        socket.playerId = playerId;
        socket.gameId = gameSession.id;
        
        const players = getGamePlayers(gameSession.id);
        const io = getIO();
        io.to(`game:${gameSession.id}`).emit('game:lobby_update', { players });
        
        socket.emit('player:joined', { playerId, gameId: gameSession.id });
      } catch (dbError) {
        socket.emit('game:error', { message: 'Name already taken' });
      }
    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }

  static async submitAnswer(socket, data) {
    try {
      const { gameId, questionId, choiceId, timeTaken } = data;
      
      if (!socket.playerId || socket.gameId !== gameId) {
        return socket.emit('game:error', { message: 'Player not found or unauthorized' });
      }
      
      const gameStmt = db.prepare('SELECT quizId FROM game_sessions WHERE id = ?');
      const gameSession = gameStmt.get(gameId);
      
      const quizStmt = db.prepare('SELECT questions FROM quizzes WHERE id = ?');
      const quiz = quizStmt.get(gameSession.quizId);
      const questions = JSON.parse(quiz.questions);
      
      const question = questions.find(q => q.id === questionId);
      if (!question) {
        return socket.emit('game:error', { message: 'Question not found' });
      }
      
      let points = 0;
      if (choiceId === question.correctAnswer) {
        const basePoints = question.points || 1000;
        const timeBonus = Math.max(0, (question.time - timeTaken) / question.time * 500);
        points = Math.round(basePoints + timeBonus);
      }
      
      const playerStmt = db.prepare('SELECT answers, score FROM players WHERE id = ?');
      const player = playerStmt.get(socket.playerId);
      
      const answers = JSON.parse(player.answers || '[]');
      
      if (answers.findIndex(a => a.questionId === questionId) >= 0) {
        return socket.emit('game:error', { message: 'Already answered this question' });
      }
      
      answers.push({
        questionId,
        selectedOption: choiceId,
        timeToAnswer: timeTaken,
        points
      });
      
      const newScore = player.score + points;
      
      const updateStmt = db.prepare(`
        UPDATE players 
        SET answers = ?, score = ? 
        WHERE id = ?
      `);
      
      updateStmt.run(JSON.stringify(answers), newScore, socket.playerId);
      
      socket.emit('answer:submitted', { points });
    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }
}

module.exports = PlayerHandlers;
const { db } = require('../../config/database');
const { getGamePlayers } = require('../../utils/gameUtils');
const { startQuestionTimer } = require('../../utils/gameUtils');
const { getIO } = require('../../config/socket');

class HostHandlers {
  static async createGame(socket, data, games) {
    try {
      const { quizId } = data;
      const gameId = generateId();
      let pin;
      let attempts = 0;
      
      do {
        pin = generatePin();
        attempts++;
      } while (db.prepare('SELECT id FROM game_sessions WHERE pin = ?').get(pin) && attempts < 10);
      
      const stmt = db.prepare(`
        INSERT INTO game_sessions (id, quizId, pin)
        VALUES (?, ?, ?)
      `);
      
      stmt.run(gameId, quizId, pin);
      
      // Store game state in memory
      games.set(gameId, {
        id: gameId,
        quizId,
        pin,
        status: 'lobby',
        currentQuestion: 0,
        hostSocketId: socket.id
      });
      
      socket.join(`game:${gameId}`);
      socket.join(`host:${gameId}`);
      
      socket.emit('game:created', { gameId, pin });
    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }

  static async startGame(socket, data, games) {
    try {
      const { gameId } = data;
      const game = games.get(gameId);
      
      if (!game || game.hostSocketId !== socket.id) {
        return socket.emit('game:error', { message: 'Game not found or unauthorized' });
      }
      
      game.status = 'active';
      game.startedAt = new Date();
      
      const stmt = db.prepare('UPDATE game_sessions SET status = ?, startedAt = ? WHERE id = ?');
      stmt.run('active', game.startedAt.toISOString(), gameId);
      
      const quizStmt = db.prepare('SELECT questions FROM quizzes WHERE id = ?');
      const quiz = quizStmt.get(game.quizId);
      const questions = JSON.parse(quiz.questions);
      
      if (questions.length > 0) {
        const firstQuestion = questions[0];
        const io = getIO();
        io.to(`game:${gameId}`).emit('game:question', {
          question: firstQuestion.text,
          choices: firstQuestion.options,
          timeLimit: firstQuestion.time || 30,
          questionNumber: 1,
          totalQuestions: questions.length
        });
        
        startQuestionTimer(gameId, firstQuestion.time || 30);
      }
    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }

  static async nextQuestion(socket, data, games) {
    try {
      const { gameId } = data;
      const game = games.get(gameId);
      
      if (!game || game.hostSocketId !== socket.id) {
        return socket.emit('game:error', { message: 'Game not found or unauthorized' });
      }
      
      game.currentQuestion++;
      
      const quizStmt = db.prepare('SELECT questions FROM quizzes WHERE id = ?');
      const quiz = quizStmt.get(game.quizId);
      const questions = JSON.parse(quiz.questions);
      const io = getIO();
      
      if (game.currentQuestion < questions.length) {
        const question = questions[game.currentQuestion];
        io.to(`game:${gameId}`).emit('game:question', {
          question: question.text,
          choices: question.options,
          timeLimit: question.time || 30,
          questionNumber: game.currentQuestion + 1,
          totalQuestions: questions.length
        });
        
        startQuestionTimer(gameId, question.time || 30);
      } else {
        // Game over
        game.status = 'finished';
        const players = getGamePlayers(gameId);
        io.to(`game:${gameId}`).emit('game:game_over', {
          finalLeaderboard: players.sort((a, b) => b.score - a.score)
        });
      }
    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }

  static async revealAnswer(socket, data, games) {
    try {
      const { gameId } = data;
      const game = games.get(gameId);
      
      if (!game || game.hostSocketId !== socket.id) {
        return socket.emit('game:error', { message: 'Game not found or unauthorized' });
      }
      
      const quizStmt = db.prepare('SELECT questions FROM quizzes WHERE id = ?');
      const quiz = quizStmt.get(game.quizId);
      const questions = JSON.parse(quiz.questions);
      const currentQ = questions[game.currentQuestion];
      
      const players = getGamePlayers(gameId);
      const choiceCounts = {};
      currentQ.options.forEach(option => {
        choiceCounts[option.id] = 0;
      });
      
      players.forEach(player => {
        const answers = JSON.parse(player.answers || '[]');
        const currentAnswer = answers.find(a => a.questionId === currentQ.id);
        if (currentAnswer) {
          choiceCounts[currentAnswer.selectedOption] = (choiceCounts[currentAnswer.selectedOption] || 0) + 1;
        }
      });
      
      const io = getIO();
      io.to(`game:${gameId}`).emit('game:reveal', {
        correctChoiceId: currentQ.correctAnswer,
        stats: { choiceCounts }
      });
      
      // Send updated leaderboard
      setTimeout(() => {
        io.to(`game:${gameId}`).emit('game:leaderboard', {
          players: players.sort((a, b) => b.score - a.score)
        });
      }, 2000);
    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }
}

module.exports = HostHandlers;
const { db } = require('../../config/database');
const { getGamePlayers } = require('../../utils/gameUtils');
const { prisma } = require('../../config/database');

class PlayerHandlers {
  static async joinGame(socket, data, io) {
    let timer;
    try {
      const { pin, playerId } = data;
      
      const game = await prisma.gameSession.findFirst({
        where: {
          pin,
          status: 'lobby'
        }
      });
      
      if (!game) {
        return socket.emit('game:error', { message: 'Game not found or already started' });
      }
      
      try {
        // check if player had already joined
        const player = await prisma.player.findFirst({
          where: {
            id: playerId,
            gameId: game.id
          }
        });

        if (!player) {
          return socket.emit('game:error', { message: 'User not registered' });
        }
        
        socket.join(`game:${game.id}`);
        socket.playerId = playerId;
        socket.gameId = game.id;
        
        const players = await getGamePlayers(game.id);
        io.to(`game:${game.id}`).emit('game:lobby_update', { players });
        
        socket.emit('player:joined', { playerId, gameId: game.id });
      } catch (dbError) {
        console.log(dbError);
        socket.emit('game:error', { message: dbError.message });
        // socket.emit('game:error', { message: 'Name already taken' });
      }
    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }

  static async submitAnswer(socket, data, io) {
    try {
      const { gameId, questionId, choiceId, timeTaken } = data;
      
      if (!socket.playerId || socket.gameId !== gameId) {
        return socket.emit('game:error', { message: 'Player not found or unauthorized' });
      }
      
      const gameSession = await prisma.gameSession.findFirstOrThrow({
        where: {
          id: gameId
        }
      });
      
      const quiz = await prisma.quiz.findFirstOrThrow({
        where: {
          id: gameSession.quizId // Fix: was 'game.quizId', should be 'gameSession.quizId'
        }
      });
      const questions = JSON.parse(quiz.questions);
      
      const question = questions.find(q => q.id === questionId);
      if (!question) {
        throw Error('Question not found');
      }
      
      let points = 0;
      if (choiceId === question.options[question.correctAnswer].id) {
        const basePoints = question.points || 1000;
        const timeBonus = Math.max(0, (question.time - timeTaken) / question.time * 500);
        points = Math.round(basePoints + timeBonus);
      }
      
      const player = await prisma.player.findFirstOrThrow({
        where: {
          id: socket.playerId,
          gameId: gameSession.id
        }
      });
      
      const answers = JSON.parse(player.answers || '[]');
      
      if (answers.findIndex(a => a.questionId === questionId) >= 0) {
        throw Error('Already answered this question' );
      }
      
      answers.push({
        questionId,
        selectedOption: choiceId,
        timeToAnswer: timeTaken,
        points
      });
      
      const newScore = player.score + points;
      
      await prisma.player.update({
        where: {
          id: socket.playerId
        },
        data: {
          answers: JSON.stringify(answers),
          score: newScore
        }
      });
      
      socket.emit('answer:submitted', { points });
    } catch (error) {
      console.error(error.message);
      socket.emit('game:error', { message: error.message });
    }
  }
}

module.exports = PlayerHandlers;
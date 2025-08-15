const { prisma } = require('../../config/database');
const { getGamePlayers } = require('../../utils/gameUtils');

class PlayerHandlers {
  static async joinGame(socket, data, roomManager) {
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
      
      const player = await prisma.player.findFirst({
        where: {
          id: playerId,
          gameId: game.id
        }
      });

      if (!player) {
        return socket.emit('game:error', { message: 'User not registered' });
      }
      
      // Use room manager to join cross-namespace room
      roomManager.joinGameRoom(socket, game.id, 'player');
      
      socket.playerId = playerId;
      socket.gameId = game.id;
      
      const players = await getGamePlayers(game.id);
      
      // Broadcast to ALL participants (host + players) using room manager
      roomManager.broadcastToGame(game.id, 'game:lobby_update', { players });
      
      socket.emit('player:joined', { playerId, gameId: game.id });
      
    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }

  static async submitAnswer(socket, data, roomManager) {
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
      
      // // After processing answer, notify host only
      // roomManager.broadcastToHost(gameId, 'host:player_answered', {
      //   playerId: socket.playerId,
      //   questionId,
      //   choiceId,
      //   points
      // });
      
      socket.emit('answer:submitted', { points });
      
    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }
}

module.exports = PlayerHandlers;
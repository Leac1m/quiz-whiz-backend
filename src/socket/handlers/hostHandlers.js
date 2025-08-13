"use strict"

const { db } = require('../../config/database');
const { getGamePlayers } = require('../../utils/gameUtils');
const { startQuestionTimer, stopQuestionTimer, calculateScore } = require('../../utils/gameUtils');
const { prisma } = require('../../config/database');


class HostHandlers {
  static async initGame(socket, data, games, io) {
    try {
      const { gameId } = data;
      
      const game = await prisma.gameSession.findFirst({
        where: {
          id: gameId,
        }
      })

      if (!game) {
        throw Error('Game not found');
      }

      const quiz = await prisma.quiz.findFirstOrThrow({
        where: {
          id: game.quizId
        }
      });
      
      
      // Check if game state is in memory
      const gameState = await games.get(gameId);
      if (!gameState) {
        // Store game state in memory
        games.set(gameId, {
          id: gameId,
          quizId: game.quizId,
          pin: game.pin,
          status: 'lobby',
          currentQuestion: 0,
          hostSocketId: socket.id
        });
      }

      socket.join(`game:${gameId}`);
      socket.join(`host:${gameId}`);
      
      const payload = { gameId, pin: game.pin, totalQuestions: quiz.questions.length}
      console.log({socket: 'game:init', data: payload});
      socket.emit('game:init',{ ...payload });
    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }

  static async startGame(socket, data, games, io) {
    try {
      const { gameId } = data;
      const game = await games.get(gameId);
      game.timer = undefined;
      
      if (!game || game.hostSocketId !== socket.id) {
        return socket.emit('game:error', { message: 'Game not found or unauthorized' });
      }
      
      game.status = 'active';
      game.startedAt = new Date();
      
      const quiz = await prisma.quiz.findFirstOrThrow({
        where: {
          id: game.quizId,
        }
      })
      const questions = JSON.parse(quiz.questions);
      
      if (questions.length > 0) {
        const firstQuestion = questions[0];
        io.to(`game:${gameId}`).emit('game:question', {
          question: firstQuestion.text,
          choices: firstQuestion.options,
          timeLimit: firstQuestion.time || 30,
          questionNumber: 1,
          totalQuestions: questions.length
        });
        
        game.timer = startQuestionTimer(gameId, firstQuestion.time || 10, io, 
          () => {
            this.revealAnswer(socket, { gameId }, games, io);
          }
        );
        games.set(game);
      }
    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }

  static async nextQuestion(socket, data, games, io) {
    try {
      const { gameId } = data;
      const game = games.get(gameId);
      
      if (!game || game.hostSocketId !== socket.id) {
        return socket.emit('game:error', { message: 'Game not found or unauthorized' });
      }
      
      game.currentQuestion++;
      
      const quiz = await prisma.quiz.findFirstOrThrow({
        where: {
          id: game.quizId,
        }
      })
      const questions = JSON.parse(quiz.questions);
      
      if (game.currentQuestion < questions.length) {
        const question = questions[game.currentQuestion];
        io.to(`game:${gameId}`).emit('game:question', {
          question: question.text,
          choices: question.options,
          timeLimit: question.time || 30,
          questionNumber: game.currentQuestion + 1,
          totalQuestions: questions.length
        });
        
        stopQuestionTimer(game.timer);
        game.timer = startQuestionTimer(gameId, question.time || 10, io,
          () => {
            this.revealAnswer(socket, { gameId }, games, io);
          }
        );
      } else {
        // Game over
        game.status = 'finished';
        stopQuestionTimer(game.timer);
        const players = await getGamePlayers(gameId);
        io.to(`game:${gameId}`).emit('game:game_over', {
          finalLeaderboard: players.sort((a, b) => b.score - a.score)
        });
      }
    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }

  static async revealAnswer(socket, data, games, io) {
    try {
      const { gameId } = data;
      const game = await games.get(gameId);
      
      if (!game || game.hostSocketId !== socket.id) {
        return socket.emit('game:error', { message: 'Game not found or unauthorized' });
      }
      
      const quiz = await prisma.quiz.findFirstOrThrow({
        where: {
          id: game.quizId,
        }
      });
      const questions = JSON.parse(quiz.questions);
      const currentQ = questions[game.currentQuestion];
      
      const players = await getGamePlayers(gameId);
      const choiceCounts = {};
      currentQ.options.forEach(option => {
        choiceCounts[option.id] = 0;
      });
      
      players.forEach(player => {
        const answers = player.answers || '[]';
        const currentAnswer = answers.find(a => a.questionId === currentQ.id);
        if (currentAnswer) {
          choiceCounts[currentAnswer.selectedOption] = (choiceCounts[currentAnswer.selectedOption] || 0) + 1;
        }
      });
      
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
      console.error(error.message);
      socket.emit('game:error', { message: error.message });
    }
  }
}

module.exports = HostHandlers;

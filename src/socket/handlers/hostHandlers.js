"use strict"

const { db } = require('../../config/database');
const { getGamePlayers } = require('../../utils/gameUtils');
const { startQuestionTimer, stopQuestionTimer } = require('../../utils/gameUtils');
const { prisma } = require('../../config/database');
const { AuthorizationError, GameError } = require('../../utils/errors');


class HostHandlers {
  /**
   * Verify host has permission to control the game
   */
  static async verifyHostPermission(socket, gameId) {
    const game = await prisma.gameSession.findFirst({
      where: { id: gameId },
      // include: { quiz: true }
    });

    if (!game) {
      throw new GameError('Game not found', 404);
    }

    // Check if user created the quiz or is the host of this game
    const user = socket.user;
    // const isQuizOwner = game.quiz.createdBy === user.id;
    const isGameHost = game.hostId === user.id;
    
    if (!isGameHost) {
      throw new AuthorizationError('You are not authorized to control this game');
    }

    return game;
  }

  static async initGame(socket, data, games, io) {
    try {
      const { gameId } = data;
      const user = socket.user;

      const gameSession = await prisma.gameSession.findFirst({
        where: { 
          id: gameId,
        },
        include: { quiz: true }
      });

      if (!gameSession) {
        throw new AuthorizationError('Could not host script');
      }

      const game = games.get(gameId);
      if (!game) {
        // Store in memory with enhanced security
        games.set(gameSession.id, {
          id: gameSession.id,
          quizId: gameSession.quizId,
          hostId: user.id,
          hostSocketId: socket.id,
          pin: gameSession.pin,
          status: 'lobby',
          currentQuestion: 0,
          createdAt: new Date()
        });
      } else {
        game.hostId = user.id;
      }
      

      socket.join(`game:${gameSession.id}`);
      socket.join(`host:${gameSession.id}`);

      socket.emit('game:init', {
        gameId: gameSession.id,
        pin: gameSession.pin,
        totalQuestions: JSON.parse(gameSession.quiz.questions).length
      });

    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }

  static async startGame(socket, data, games, io) {
    try {
      const { gameId } = data;
      
      // Verify authorization
      await this.verifyHostPermission(socket, gameId);
      
      const game = games.get(gameId);
      if (!game) {
        throw new GameError('Game session not found', 404);
      }

      // Additional check: ensure socket is the current host
      if (game.hostSocketId !== socket.id) {
        throw new AuthorizationError('Socket session mismatch');
      }

      game.status = 'active';
      game.startedAt = new Date();

      // Update database
      await prisma.gameSession.update({
        where: { id: gameId },
        data: { 
          status: 'active',
        }
      });

      // Continue with existing game logic...
      const quiz = await prisma.quiz.findFirstOrThrow({
        where: { id: game.quizId }
      });
      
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
      }

    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }

  static async nextQuestion(socket, data, games, io) {
    try {
      const { gameId } = data;
      
      // Verify authorization
      await this.verifyHostPermission(socket, gameId);
      
      const game = games.get(gameId);
      if (!game || game.hostSocketId !== socket.id) {
        throw new AuthorizationError('Unauthorized access to game');
      }

      // Continue with existing logic...
      game.currentQuestion++;
      
      const quiz = await prisma.quiz.findFirstOrThrow({
        where: { id: game.quizId }
      });
      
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
      
      // Verify authorization
      await this.verifyHostPermission(socket, gameId);
      
      const game = games.get(gameId);
      if (!game || game.hostSocketId !== socket.id) {
        throw new AuthorizationError('Unauthorized access to game');
      }
      
      const quiz = await prisma.quiz.findFirstOrThrow({
        where: { id: game.quizId }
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

  static generatePin() {
    return Math.floor(1000 + Math.random() * 9000).toString();
  }
}

module.exports = HostHandlers;

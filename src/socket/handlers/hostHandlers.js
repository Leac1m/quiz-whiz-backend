"use strict"

const { db } = require('../../config/database');
const { getGamePlayers } = require('../../utils/gameUtils');
const { startQuestionTimer, stopQuestionTimer } = require('../../utils/gameUtils');
const { prisma } = require('../../config/database');
const { AuthorizationError, GameError } = require('../../utils/errors');

// Timestamps (milliseconds)
const leaderboard_to_nextquestion = 5000;
const revealed_answers_to_leader_board = 2000;

class HostHandlers {
  /**
   * Verify host has permission to control the game
   */
  static async verifyHostPermission(socket, gameId, games) {
    const game = games.get(gameId);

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

  static async initGame(socket, data, games, roomManager) {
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

      // const game = games.get(gameId);
      // if (!game) {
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
      // } else {
      //   game.hostId = user.id;
      //   game.hostSocketId = socket.id;
      // }

      // Use room manager to join cross-namespace room
      roomManager.joinGameRoom(socket, gameSession.id, 'host');
      
      // Also join host-specific room
      socket.join(`host:${gameSession.id}`);

      socket.emit('game:init', {
        gameId: gameSession.id,
        pin: gameSession.pin,
        totalQuestions: JSON.parse(gameSession.quiz.questions).length
      });
      const players = await getGamePlayers(gameSession.id);
      roomManager.broadcastToGame(gameSession.id, 'game:lobby_update', { players });
    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }

  static async startGame(socket, data, games, roomManager) {
    try {
      const { gameId } = data;
      
      // Verify authorization
      await this.verifyHostPermission(socket, gameId, games);
      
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
        
        // Use room manager to broadcast to all participants (host + players)
        roomManager.broadcastToGame(gameId, 'game:question', {
          question: firstQuestion.text,
          choices: firstQuestion.options,
          timeLimit: firstQuestion.time || 30,
          questionNumber: 1,
          totalQuestions: questions.length
        });
        
        startQuestionTimer(game, firstQuestion.time || 10, roomManager, 
          () => {
            this.revealAnswer(socket, { gameId }, games, roomManager);
          }
        );
      }

    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }

  static async nextQuestion(socket, data, games, roomManager) {
    try {
      const { gameId } = data;

      const game = games.get(gameId);
      if (!game || game.hostSocketId !== socket.id) {
        throw new AuthorizationError('Unauthorized access to game');
      }

      // Clear auto time if present
      clearInterval(game.gameSwithTimer);
      stopQuestionTimer(game.timer);

      
      // Verify authorization
      await this.verifyHostPermission(socket, gameId, games);
      

      game.currentQuestion++;
      
      const quiz = await prisma.quiz.findFirstOrThrow({
        where: { id: game.quizId }
      });
      
      const questions = JSON.parse(quiz.questions);
      
      if (game.currentQuestion < questions.length) {
        const question = questions[game.currentQuestion];
        
        // Use room manager to broadcast to all participants
        roomManager.broadcastToGame(gameId, 'game:question', {
          question: question.text,
          choices: question.options,
          timeLimit: question.time || 30,
          questionNumber: game.currentQuestion + 1,
          totalQuestions: questions.length
        });

        startQuestionTimer(game, question.time || 10, roomManager,
          () => {
            this.revealAnswer(socket, { gameId }, games, roomManager);
          }
        );
      } else {
        // Game over
        game.status = 'finished';
        stopQuestionTimer(game.timer);
        
        const players = await getGamePlayers(gameId);
        
        // Use room manager to broadcast game over to all participants
        roomManager.broadcastToGame(gameId, 'game:game_over', {
          finalLeaderboard: players.sort((a, b) => b.score - a.score)
        });
      }

    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  }

  static async revealAnswer(socket, data, games, roomManager) {
    try {
      const { gameId } = data;
      
      // Verify authorization
      await this.verifyHostPermission(socket, gameId, games);
      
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
        const answers = player.answers || [];
        const currentAnswer = answers.find(a => a.questionId === currentQ.id);
        if (currentAnswer) {
          choiceCounts[currentAnswer.selectedOption] = (choiceCounts[currentAnswer.selectedOption] || 0) + 1;
        }
      });
      
      // Use room manager to broadcast reveal to all participants
      roomManager.broadcastToGame(gameId, 'game:reveal', {
        correctChoiceId: currentQ.correctAnswer,
        stats: { choiceCounts }
      });
      
      // Send updated leaderboard after delay
      setTimeout(async () => {
        const updatedPlayers = await getGamePlayers(gameId);
        roomManager.broadcastToGame(gameId, 'game:leaderboard', {
          players: updatedPlayers.sort((a, b) => b.score - a.score)
        });
      }, revealed_answers_to_leader_board);

      // Send host-specific statistics
      roomManager.broadcastToHost(gameId, 'host:question_stats', {
        questionId: currentQ.id,
        totalAnswers: players.length,
        correctAnswers: players.filter(p => {
          const answers = p.answers || [];
          const answer = answers.find(a => a.questionId === currentQ.id);
          return answer && answer.selectedOption === currentQ.correctAnswer;
        }).length,
        choiceCounts
      });

      // automate switching to next question
       game.gameSwithTimer = setTimeout(async () => {
        this.nextQuestion(socket, { gameId}, games, roomManager);
      }, leaderboard_to_nextquestion);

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

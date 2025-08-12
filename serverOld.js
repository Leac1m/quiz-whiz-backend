// server.js
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

// Initialize Express app
const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

// Initialize SQLite database
const db = new Database('quizwhiz.db');

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS quizzes (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    categories TEXT,
    questions TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    status TEXT DEFAULT 'draft'
  );

  CREATE TABLE IF NOT EXISTS game_sessions (
    id TEXT PRIMARY KEY,
    quizId TEXT,
    pin TEXT UNIQUE,
    status TEXT DEFAULT 'lobby',
    players TEXT DEFAULT '[]',
    currentQuestion INTEGER DEFAULT 0,
    startedAt DATETIME,
    FOREIGN KEY (quizId) REFERENCES quizzes (id)
  );

  CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,
    gameId TEXT,
    name TEXT,
    score INTEGER DEFAULT 0,
    answers TEXT DEFAULT '[]',
    FOREIGN KEY (gameId) REFERENCES game_sessions (id)
  );
`);

// File upload configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = 'uploads/';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// Utility functions
function generatePin() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// Quiz Management API
app.post('/api/quizzes', (req, res) => {
  try {
    const { title, description, categories, questions } = req.body;
    const id = generateId();
    
    const stmt = db.prepare(`
      INSERT INTO quizzes (id, title, description, categories, questions)
      VALUES (?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      id, 
      title, 
      description || '', 
      JSON.stringify(categories || []), 
      JSON.stringify(questions || [])
    );
    
    res.json({ id, title, description, categories, questions, status: 'draft' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/quizzes', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM quizzes ORDER BY createdAt DESC');
    const quizzes = stmt.all().map(quiz => ({
      ...quiz,
      categories: JSON.parse(quiz.categories),
      questions: JSON.parse(quiz.questions)
    }));
    
    res.json(quizzes);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/quizzes/:id', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM quizzes WHERE id = ?');
    const quiz = stmt.get(req.params.id);
    
    if (!quiz) {
      return res.status(404).json({ error: 'Quiz not found' });
    }
    
    const parsedQuiz = {
      ...quiz,
      categories: JSON.parse(quiz.categories),
      questions: JSON.parse(quiz.questions)
    };
    
    res.json(parsedQuiz);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/quizzes/:id', (req, res) => {
  try {
    const { title, description, categories, questions, status } = req.body;
    
    const stmt = db.prepare(`
      UPDATE quizzes 
      SET title = ?, description = ?, categories = ?, questions = ?, status = ?
      WHERE id = ?
    `);
    
    const result = stmt.run(
      title,
      description || '',
      JSON.stringify(categories || []),
      JSON.stringify(questions || []),
      status || 'draft',
      req.params.id
    );
    
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Quiz not found' });
    }
    
    res.json({ message: 'Quiz updated successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/quizzes/:id', (req, res) => {
  try {
    const stmt = db.prepare('DELETE FROM quizzes WHERE id = ?');
    const result = stmt.run(req.params.id);
    
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Quiz not found' });
    }
    
    res.json({ message: 'Quiz deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Game Management API
app.post('/api/games/create', (req, res) => {
  try {
    const { quizId } = req.body;
    const gameId = generateId();
    let pin;
    let attempts = 0;
    
    // Generate unique PIN
    do {
      pin = generatePin();
      attempts++;
    } while (db.prepare('SELECT id FROM game_sessions WHERE pin = ?').get(pin) && attempts < 10);
    
    if (attempts >= 10) {
      return res.status(500).json({ error: 'Unable to generate unique PIN' });
    }
    
    const stmt = db.prepare(`
      INSERT INTO game_sessions (id, quizId, pin)
      VALUES (?, ?, ?)
    `);
    
    stmt.run(gameId, quizId, pin);
    
    res.json({ gameId, pin });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/games/join', (req, res) => {
  try {
    const { pin, name } = req.body;
    
    const gameStmt = db.prepare('SELECT * FROM game_sessions WHERE pin = ? AND status = "lobby"');
    const game = gameStmt.get(pin);
    
    if (!game) {
      return res.status(404).json({ error: 'Game not found or already started' });
    }
    
    const playerId = generateId();
    const playerStmt = db.prepare(`
      INSERT INTO players (id, gameId, name)
      VALUES (?, ?, ?)
    `);
    
    try {
      playerStmt.run(playerId, game.id, name);
      
      // Emit lobby update to all players in the game room
      io.to(`game:${game.id}`).emit('game:lobby_update', {
        players: getGamePlayers(game.id)
      });
      
      res.json({ playerId, gameId: game.id });
    } catch (dbError) {
      if (dbError.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        res.status(400).json({ error: 'Name already taken' });
      } else {
        throw dbError;
      }
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/games/:id/leaderboard', (req, res) => {
  try {
    const players = getGamePlayers(req.params.id);
    const sortedPlayers = players.sort((a, b) => b.score - a.score);
    res.json({ players: sortedPlayers });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Helper function to get game players
function getGamePlayers(gameId) {
  const stmt = db.prepare('SELECT * FROM players WHERE gameId = ? ORDER BY score DESC');
  return stmt.all(gameId).map(player => ({
    ...player,
    answers: JSON.parse(player.answers || '[]')
  }));
}

// AI Integration (mock implementation)
app.post('/api/ai/suggest-categories', (req, res) => {
  // Mock AI category suggestions
  const suggestions = [
    'Science & Nature',
    'History',
    'Geography',
    'Sports',
    'Entertainment',
    'Technology',
    'Literature',
    'Art & Culture'
  ];
  
  res.json({ suggestions });
});

// File upload endpoint
app.post('/api/upload', upload.single('media'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    
    res.json({ 
      mediaUrl: `/uploads/${req.file.filename}`,
      originalName: req.file.originalname
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// WebSocket implementation
const games = new Map(); // Store active games in memory

io.on('connection', (socket) => {
  console.log('New client connected:', socket.id);

  // Host events
  socket.on('host:create_game', async (data) => {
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
  });

  socket.on('host:start_game', (data) => {
    try {
      const { gameId } = data;
      const game = games.get(gameId);
      
      if (!game || game.hostSocketId !== socket.id) {
        return socket.emit('game:error', { message: 'Game not found or unauthorized' });
      }
      
      game.status = 'active';
      game.startedAt = new Date();
      
      // Update database
      const stmt = db.prepare('UPDATE game_sessions SET status = ?, startedAt = ? WHERE id = ?');
      stmt.run('active', game.startedAt.toISOString(), gameId);
      
      // Get quiz questions
      const quizStmt = db.prepare('SELECT questions FROM quizzes WHERE id = ?');
      const quiz = quizStmt.get(game.quizId);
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
        
        // Start countdown timer
        startQuestionTimer(gameId, firstQuestion.time || 30);
      }
    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  });

  socket.on('host:next_question', (data) => {
    try {
      const { gameId } = data;
      const game = games.get(gameId);
      
      if (!game || game.hostSocketId !== socket.id) {
        return socket.emit('game:error', { message: 'Game not found or unauthorized' });
      }
      
      game.currentQuestion++;
      
      // Get quiz questions
      const quizStmt = db.prepare('SELECT questions FROM quizzes WHERE id = ?');
      const quiz = quizStmt.get(game.quizId);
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
  });

  socket.on('host:reveal_answer', (data) => {
    try {
      const { gameId } = data;
      const game = games.get(gameId);
      
      if (!game || game.hostSocketId !== socket.id) {
        return socket.emit('game:error', { message: 'Game not found or unauthorized' });
      }
      
      // Get current question and correct answer
      const quizStmt = db.prepare('SELECT questions FROM quizzes WHERE id = ?');
      const quiz = quizStmt.get(game.quizId);
      const questions = JSON.parse(quiz.questions);
      const currentQ = questions[game.currentQuestion];
      
      // Calculate answer statistics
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
  });

  // Player events
  socket.on('player:join', (data) => {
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
        io.to(`game:${gameSession.id}`).emit('game:lobby_update', { players });
        
        socket.emit('player:joined', { playerId, gameId: gameSession.id });
      } catch (dbError) {
        socket.emit('game:error', { message: 'Name already taken' });
      }
    } catch (error) {
      socket.emit('game:error', { message: error.message });
    }
  });

  socket.on('player:answer', (data) => {
    try {
      const { gameId, questionId, choiceId, timeTaken } = data;
      
      if (!socket.playerId || socket.gameId !== gameId) {
        return socket.emit('game:error', { message: 'Player not found or unauthorized' });
      }
      
      // Get question details for scoring
      const gameStmt = db.prepare('SELECT quizId FROM game_sessions WHERE id = ?');
      const gameSession = gameStmt.get(gameId);
      
      const quizStmt = db.prepare('SELECT questions FROM quizzes WHERE id = ?');
      const quiz = quizStmt.get(gameSession.quizId);
      const questions = JSON.parse(quiz.questions);
      
      const question = questions.find(q => q.id === questionId);
      if (!question) {
        return socket.emit('game:error', { message: 'Question not found' });
      }
      
      // Calculate points
      let points = 0;
      if (choiceId === question.correctAnswer) {
        const basePoints = question.points || 1000;
        const timeBonus = Math.max(0, (question.time - timeTaken) / question.time * 500);
        points = Math.round(basePoints + timeBonus);
      }
      
      // Get player's current answers
      const playerStmt = db.prepare('SELECT answers, score FROM players WHERE id = ?');
      const player = playerStmt.get(socket.playerId);
      
      const answers = JSON.parse(player.answers || '[]');
      
      // Check if player already answered this question
      const existingAnswerIndex = answers.findIndex(a => a.questionId === questionId);
      if (existingAnswerIndex >= 0) {
        return socket.emit('game:error', { message: 'Already answered this question' });
      }
      
      // Add new answer
      answers.push({
        questionId,
        selectedOption: choiceId,
        timeToAnswer: timeTaken,
        points
      });
      
      const newScore = player.score + points;
      
      // Update player in database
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
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

// Question timer function
function startQuestionTimer(gameId, duration) {
  let timeLeft = duration;
  
  const timer = setInterval(() => {
    io.to(`game:${gameId}`).emit('game:time', { secondsLeft: timeLeft });
    timeLeft--;
    
    if (timeLeft < 0) {
      clearInterval(timer);
      // Timer ended - could auto-reveal answer here
    }
  }, 1000);
}

// Cleanup function for old games
function cleanupOldGames() {
  try {
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    
    // Delete old game sessions
    const deleteGamesStmt = db.prepare(`
      DELETE FROM game_sessions 
      WHERE status = 'finished' AND startedAt < ?
    `);
    deleteGamesStmt.run(oneDayAgo.toISOString());
    
    // Delete orphaned players
    const deletePlayersStmt = db.prepare(`
      DELETE FROM players 
      WHERE gameId NOT IN (SELECT id FROM game_sessions)
    `);
    deletePlayersStmt.run();
    
    console.log('Cleaned up old games');
  } catch (error) {
    console.error('Error cleaning up old games:', error);
  }
}

// Run cleanup daily
setInterval(cleanupOldGames, 24 * 60 * 60 * 1000);

// Health check endpoint
app.get('/api/health', (req, res) => {
  const activeGames = games.size;
  const totalConnections = io.engine.clientsCount;
  
  res.json({
    status: 'healthy',
    activeGames,
    totalConnections,
    timestamp: new Date().toISOString()
  });
});

// Error handling middleware
app.use((error, req, res, next) => {
  console.error('Error:', error);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
const PORT = process.env.PORT || 3001;
const HOST = process.env.HOST || '0.0.0.0';

server.listen(PORT, HOST, () => {
  console.log(`QuizWhiz Backend running on ${HOST}:${PORT}`);
  console.log(`Access the API at http://${HOST}:${PORT}`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down server...');
  db.close();
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

module.exports = { app, server, db };
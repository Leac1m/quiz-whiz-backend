const express = require('express');
const quizRoutes = require('./quizRoutes');
const gameRoutes = require('./gameRoutes');
const uploadRoutes = require('./uploadRoutes');
const aiRoutes = require('./aiRoutes');
const healthRoutes = require('./healthRoutes');
const authRoutes = require('./authRoutes');

const router = express.Router();


router.get('/', (req, res) => {
    res.status(200).send('ok');
  });

// Mount routes
router.use('/api/quizzes', quizRoutes);
router.use('/api/games', gameRoutes);
router.use('/api/upload', uploadRoutes);
router.use('/api/ai', aiRoutes);
router.use('/api/health', healthRoutes);
router.use('/api/auth', authRoutes);

module.exports = router;
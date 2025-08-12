const express = require('express');
const GameController = require('../controllers/gameController');

const router = express.Router();

router.post('/create', GameController.create);
router.post('/join', GameController.join);
router.get('/:id/leaderboard', GameController.getLeaderboard);

module.exports = router;
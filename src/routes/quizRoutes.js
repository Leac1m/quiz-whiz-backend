const express = require('express');
const QuizController = require('../controllers/quizController');

const router = express.Router();

router.post('/', QuizController.create);
router.get('/', QuizController.getAll);
router.get('/:id', QuizController.getById);
router.put('/:id', QuizController.update);
router.delete('/:id', QuizController.delete);

module.exports = router;
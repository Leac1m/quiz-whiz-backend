const express = require('express');
const AIController = require('../controllers/aiController');

const router = express.Router();

router.post('/suggest-categories', AIController.suggestCategories);

module.exports = router;
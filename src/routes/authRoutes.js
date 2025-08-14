const express = require('express');
const router = express.Router();
const AuthController = require('../controllers/authController');
const { validateRequest } = require('../middleware/validateRequest');

// Validation for login
const validateLogin = validateRequest((body) => {
  const { username, password } = body;
  
  if (!username?.trim()) {
    throw new Error('Username is required');
  }
  
  if (!password?.trim()) {
    throw new Error('Password is required');
  }
});

// Auth routes
router.post('/login', validateLogin, AuthController.hostLogin);
router.post('/guest-token', AuthController.guestToken);

module.exports = router;
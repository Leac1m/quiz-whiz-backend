const { generateToken } = require('../middleware/auth');
const { ValidationError } = require('../utils/errors');

class AuthController {
  /**
   * Host login - simple implementation
   */
  static async hostLogin(req, res) {
    try {
      const { username, password } = req.body;
      
      if (!username || !password) {
        throw new ValidationError('Username and password required');
      }
      
      // Simple validation - replace with proper user verification
      if (username === 'host' && password === 'password') {
        const token = generateToken({ 
          id: 'host_001',
          username,
          role: 'host'
        });
        
        res.json({ 
          token,
          user: { id: 'host_001', username, role: 'host' }
        });
      } else {
        res.status(401).json({ error: 'Invalid credentials' });
      }
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }

  /**
   * Generate guest token for quiz creators
   */
  static async guestToken(req, res) {
    try {
      const { quizId } = req.body;
      
      if (!quizId) {
        throw new ValidationError('Quiz ID required');
      }
      
      const token = generateToken({
        id: `guest_${Date.now()}`,
        quizId,
        role: 'guest_host'
      }, '2h'); // Shorter expiry for guests
      
      res.json({ token });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
}

module.exports = AuthController;
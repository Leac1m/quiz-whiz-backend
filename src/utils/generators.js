/**
 * Generate a random 4-digit PIN for game sessions
 */
function generatePin() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

/**
 * Generate a unique ID using timestamp and random string
 */
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

module.exports = {
  generatePin,
  generateId
};
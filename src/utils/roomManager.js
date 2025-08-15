class RoomManager {
  constructor(io) {
    this.io = io;
    this.hostNamespace = io.of('/host');
    this.playerNamespace = io.of('/player');
  }

  /**
   *  return io
   */
  getIo() {
    this.io;
  }

  /**
   * Join a socket to a cross-namespace room
   */
  joinGameRoom(socket, gameId, socketType = 'player') {
    const roomName = `game:${gameId}`;
    
    // Join the socket to its namespace-specific room
    socket.join(roomName);
    
    // Store metadata for cross-namespace operations
    socket.gameId = gameId;
    socket.socketType = socketType;
    
    console.log(`${socketType} ${socket.id} joined room ${roomName}`);
  }

  /**
   * Broadcast to ALL participants in a game (cross-namespace)
   */
  broadcastToGame(gameId, event, data) {
    const roomName = `game:${gameId}`;
    
    // Broadcast to both namespaces
    this.hostNamespace.to(roomName).emit(event, data);
    this.playerNamespace.to(roomName).emit(event, data);
    
    console.log(`Broadcasting ${event} to game ${gameId}`);
  }

  /**
   * Broadcast only to players in a game
   */
  broadcastToPlayers(gameId, event, data) {
    const roomName = `game:${gameId}`;
    this.playerNamespace.to(roomName).emit(event, data);
  }

  /**
   * Broadcast only to host in a game
   */
  broadcastToHost(gameId, event, data) {
    const roomName = `game:${gameId}`;
    this.hostNamespace.to(roomName).emit(event, data);
  }

  /**
   * Get all sockets in a game across namespaces
   */
  async getGameParticipants(gameId) {
    const roomName = `game:${gameId}`;
    
    const hostSockets = await this.hostNamespace.in(roomName).fetchSockets();
    const playerSockets = await this.playerNamespace.in(roomName).fetchSockets();
    
    return {
      hosts: hostSockets,
      players: playerSockets,
      total: hostSockets.length + playerSockets.length
    };
  }

  /**
   * Remove socket from all game rooms
   */
  leaveAllRooms(socket) {
    if (socket.gameId) {
      socket.leave(`game:${socket.gameId}`);
      console.log(`Socket ${socket.id} left game ${socket.gameId}`);
    }
  }
}

module.exports = RoomManager;
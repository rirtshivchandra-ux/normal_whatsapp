/**
 * Session Management Utilities
 * Helps prevent multiple session conflicts
 */

export class SessionManager {
  private static activeConnections: Map<string, { timestamp: number; sessionId: string }> = new Map();
  
  /**
   * Check if a user already has an active connection attempt
   */
  static isConnectionInProgress(userId: string): boolean {
    const existing = this.activeConnections.get(userId);
    if (!existing) return false;
    
    // Consider connection attempt stale after 30 seconds
    const isStale = Date.now() - existing.timestamp > 30000;
    if (isStale) {
      this.activeConnections.delete(userId);
      return false;
    }
    
    return true;
  }
  
  /**
   * Mark a connection attempt as in progress
   */
  static markConnectionInProgress(userId: string, sessionId: string): void {
    this.activeConnections.set(userId, {
      timestamp: Date.now(),
      sessionId
    });
  }
  
  /**
   * Clear connection attempt marker
   */
  static clearConnectionAttempt(userId: string): void {
    this.activeConnections.delete(userId);
  }
  
  /**
   * Get all active connection attempts (for debugging)
   */
  static getActiveConnections(): Map<string, { timestamp: number; sessionId: string }> {
    return new Map(this.activeConnections);
  }
  
  /**
   * Clean up stale connection attempts
   */
  static cleanupStaleConnections(): void {
    const now = Date.now();
    for (const [userId, connection] of this.activeConnections.entries()) {
      if (now - connection.timestamp > 60000) { // 1 minute
        this.activeConnections.delete(userId);
      }
    }
  }
}

// Clean up stale connections every 5 minutes
setInterval(() => {
  SessionManager.cleanupStaleConnections();
}, 5 * 60 * 1000);
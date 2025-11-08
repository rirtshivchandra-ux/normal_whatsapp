import { AppDataSource } from "../config/data-source";
import { WhatsAppSession, ConnectionState } from "../models/WhatsAppSession";

/**
 * Utility to clean up corrupted auth state data
 */
export async function cleanupCorruptedAuthState() {
  try {
    const sessionRepo = AppDataSource.getRepository(WhatsAppSession);
    
    console.log('🧹 Starting auth state cleanup...');
    
    // Find all sessions
    const sessions = await sessionRepo.find();
    
    let cleanedCount = 0;
    
    for (const session of sessions) {
      let needsUpdate = false;
      const updates: Partial<WhatsAppSession> = {};
      
      // Check and clean creds
      if (session.creds) {
        try {
          JSON.parse(session.creds);
        } catch (error) {
          console.log(`🔧 Cleaning corrupted creds for user ${session.userId}`);
          updates.creds = undefined;
          needsUpdate = true;
        }
      }
      
      // Check and clean keys
      if (session.keys) {
        try {
          JSON.parse(session.keys);
        } catch (error) {
          console.log(`🔧 Cleaning corrupted keys for user ${session.userId}`);
          updates.keys = undefined;
          needsUpdate = true;
        }
      }
      
      // Reset failed sessions
      if (session.connectionState === ConnectionState.FAILED) {
        console.log(`🔄 Resetting failed session for user ${session.userId}`);
        updates.connectionState = ConnectionState.DISCONNECTED;
        updates.error = undefined;
        updates.retryCount = 0;
        needsUpdate = true;
      }
      
      if (needsUpdate) {
        await sessionRepo.update({ userId: session.userId }, updates);
        cleanedCount++;
      }
    }
    
    console.log(`✅ Auth state cleanup complete. Cleaned ${cleanedCount} sessions.`);
    return { success: true, cleanedCount };
    
  } catch (error) {
    console.error('❌ Error during auth state cleanup:', error);
    return { success: false, error: String(error) };
  }
}

/**
 * Reset a specific user's auth state
 */
export async function resetUserAuthState(userId: string) {
  try {
    const sessionRepo = AppDataSource.getRepository(WhatsAppSession);
    
    console.log(`🔄 Resetting auth state for user ${userId}`);
    
    await sessionRepo.update({ userId }, {
      creds: undefined,
      keys: undefined,
      connectionState: ConnectionState.DISCONNECTED,
      error: undefined,
      retryCount: 0,
      qrCode: undefined,
      lastActive: new Date()
    });
    
    console.log(`✅ Auth state reset complete for user ${userId}`);
    return { success: true };
    
  } catch (error) {
    console.error(`❌ Error resetting auth state for user ${userId}:`, error);
    return { success: false, error: String(error) };
  }
}
import { AppDataSource } from "../src/config/data-source";
import { resetUserAuthState } from "../src/utils/cleanup-auth-state";

/**
 * Script to reset a specific user's WhatsApp session
 * Usage: npx ts-node scripts/reset-user-session.ts <userId>
 */
async function main() {
  const userId = process.argv[2];
  
  if (!userId) {
    console.error('❌ Please provide a userId as argument');
    console.log('Usage: npx ts-node scripts/reset-user-session.ts <userId>');
    process.exit(1);
  }
  
  try {
    console.log(`🔄 Initializing database connection...`);
    await AppDataSource.initialize();
    console.log(`✅ Database connected`);
    
    console.log(`\n🔄 Resetting session for user: ${userId}`);
    const result = await resetUserAuthState(userId);
    
    if (result.success) {
      console.log(`✅ Session reset successfully!`);
      console.log(`\n📝 Next steps:`);
      console.log(`1. Restart your server`);
      console.log(`2. Call the login endpoint again to create a new session`);
      console.log(`3. Scan the new QR code`);
    } else {
      console.error(`❌ Failed to reset session:`, result.error);
    }
    
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await AppDataSource.destroy();
    process.exit(0);
  }
}

main();

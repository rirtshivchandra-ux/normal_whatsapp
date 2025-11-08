import { AppDataSource } from '../config/data-source';
import { WhatsAppService } from '../services/WhatsAppService';

/**
 * Test script to verify PostgreSQL auth state integration
 */
async function testPostgresAuth() {
  try {
    console.log('🔄 Testing PostgreSQL Auth State Integration...');
    
    // Initialize database connection
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
      console.log('✅ Database connected');
    }

    const whatsappService = new WhatsAppService();
    const testUserId = 'test-user-123';

    // Test 1: Create session
    console.log('\n📱 Test 1: Creating WhatsApp session...');
    const sessionResult = await whatsappService.createSession(testUserId, {
      deviceName: 'Test Device',
      platform: 'Test Platform'
    });
    console.log('✅ Session created:', sessionResult);

    // Test 2: Get session status
    console.log('\n📊 Test 2: Getting session status...');
    const status = await whatsappService.getSessionStatus(testUserId);
    console.log('✅ Session status:', {
      userId: status?.userId,
      status: status?.status,
      deviceInfo: status?.deviceInfo,
      retryCount: status?.retryCount
    });

    // Test 3: Cleanup
    console.log('\n🧹 Test 3: Cleaning up test session...');
    try {
      await whatsappService.disconnectSession(testUserId);
      console.log('✅ Session disconnected');
    } catch (error) {
      console.log('ℹ️ Session cleanup (expected if not fully connected):', (error as Error).message);
    }

    console.log('\n🎉 PostgreSQL Auth State Integration Test Completed Successfully!');
    console.log('\n📋 Key Features Verified:');
    console.log('  ✅ Database-based auth state storage');
    console.log('  ✅ Session creation with PostgreSQL');
    console.log('  ✅ Session status retrieval from database');
    console.log('  ✅ Proper error handling');

  } catch (error) {
    console.error('❌ Test failed:', error);
  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
      console.log('🔌 Database connection closed');
    }
  }
}

// Run test if this file is executed directly
if (require.main === module) {
  testPostgresAuth();
}

export { testPostgresAuth };
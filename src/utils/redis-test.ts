import Redis from 'ioredis';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

async function testRedisConnection() {
  const redis = new Redis({
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    username: process.env.REDIS_USERNAME || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB || '0'),
    enableReadyCheck: false,
    maxRetriesPerRequest: 3,
    connectTimeout: 10000,
    lazyConnect: true,
    // TLS disabled for now - Redis Cloud endpoint may not require it
    // tls: process.env.REDIS_HOST?.includes('redis-cloud.com') ? {} : undefined,
  });

  try {
    console.log('🔄 Testing Redis connection...');
    await redis.connect();
    
    // Test basic operations
    await redis.set('test-key', 'test-value');
    const value = await redis.get('test-key');
    await redis.del('test-key');
    
    console.log('✅ Redis connection successful!');
    console.log(`📊 Redis info: ${JSON.stringify({
      host: redis.options.host,
      port: redis.options.port,
      db: redis.options.db,
      testValue: value
    })}`);
    
    await redis.disconnect();
    return true;
  } catch (error) {
    console.error('❌ Redis connection failed:', error);
    await redis.disconnect();
    return false;
  }
}

// Run the test if this file is executed directly
if (require.main === module) {
  testRedisConnection()
    .then((success) => {
      process.exit(success ? 0 : 1);
    })
    .catch((error) => {
      console.error('Test failed:', error);
      process.exit(1);
    });
}

export { testRedisConnection };
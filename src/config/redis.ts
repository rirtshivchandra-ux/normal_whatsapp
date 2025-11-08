import Redis from 'ioredis';
import { Queue } from 'bullmq';

// Redis connection configuration
const redisConfig = {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  username: process.env.REDIS_USERNAME || undefined,
  password: process.env.REDIS_PASSWORD || undefined,
  db: parseInt(process.env.REDIS_DB || '0'),
  enableReadyCheck: false,
  maxRetriesPerRequest: 3,
  connectTimeout: 10000,
  lazyConnect: true,
  retryDelayOnFailover: 100,
  retryDelayOnClusterDown: 300,
  retryDelayOnReconnect: 100,
  // TLS disabled for now - Redis Cloud endpoint may not require it
  // tls: process.env.REDIS_HOST?.includes('redis-cloud.com') ? {} : undefined,
};

// Create Redis client instance with connection handling
export const redisClient = new Redis(redisConfig);

// Add connection timeout handling
let isRedisConnected = false;

// Test connection on startup
redisClient.connect().catch((error) => {
  console.warn('⚠️ Redis connection failed on startup:', error.message);
  console.log('📝 Application will continue without Redis. Some features may be limited.');
});

// Create BullMQ connection
export const bullMQConnection = {
  host: redisConfig.host,
  port: redisConfig.port,
  username: redisConfig.username,
  password: redisConfig.password,
  db: redisConfig.db,
};

// Campaign message queue
export const campaignQueue = new Queue('campaign-messages', {
  connection: bullMQConnection,
  defaultJobOptions: {
    removeOnComplete: 100,
    removeOnFail: 50,
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
  },
});

// Sync queue for WhatsApp data synchronization
export const syncQueue = new Queue('whatsapp-sync', {
  connection: bullMQConnection,
  defaultJobOptions: {
    removeOnComplete: 50,
    removeOnFail: 25,
    attempts: 2,
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
  },
});

// Redis event handlers
redisClient.on('connect', () => {
  console.log('✅ Redis connected successfully');
  isRedisConnected = true;
});

redisClient.on('error', (error) => {
  console.error('❌ Redis connection error:', error.message);
  isRedisConnected = false;
});

redisClient.on('ready', () => {
  console.log('🚀 Redis is ready to accept commands');
  isRedisConnected = true;
});

redisClient.on('close', () => {
  console.warn('⚠️ Redis connection closed');
  isRedisConnected = false;
});

// Export connection status checker
export const isRedisAvailable = () => isRedisConnected;

export default redisClient;
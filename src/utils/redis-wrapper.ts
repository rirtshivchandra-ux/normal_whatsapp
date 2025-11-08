import { redisClient, isRedisAvailable } from '../config/redis';
import { logger } from '../services/LoggingService';

/**
 * Redis wrapper with fallback handling
 * Provides graceful degradation when Redis is not available
 */
export class RedisWrapper {
  private fallbackStorage: Map<string, any> = new Map();

  async get(key: string): Promise<string | null> {
    try {
      if (isRedisAvailable()) {
        return await redisClient.get(key);
      } else {
        logger.warn('Redis not available, using fallback storage', { key });
        return this.fallbackStorage.get(key) || null;
      }
    } catch (error) {
      logger.error('Redis GET operation failed', error as Error, { key });
      return this.fallbackStorage.get(key) || null;
    }
  }

  async set(key: string, value: string, ttl?: number): Promise<void> {
    try {
      if (isRedisAvailable()) {
        if (ttl) {
          await redisClient.setex(key, ttl, value);
        } else {
          await redisClient.set(key, value);
        }
      } else {
        logger.warn('Redis not available, using fallback storage', { key });
        this.fallbackStorage.set(key, value);
        
        // Simulate TTL with setTimeout for fallback
        if (ttl) {
          setTimeout(() => {
            this.fallbackStorage.delete(key);
          }, ttl * 1000);
        }
      }
    } catch (error) {
      logger.error('Redis SET operation failed', error as Error, { key });
      this.fallbackStorage.set(key, value);
    }
  }

  async del(key: string): Promise<void> {
    try {
      if (isRedisAvailable()) {
        await redisClient.del(key);
      } else {
        this.fallbackStorage.delete(key);
      }
    } catch (error) {
      logger.error('Redis DEL operation failed', error as Error, { key });
      this.fallbackStorage.delete(key);
    }
  }

  async incr(key: string): Promise<number> {
    try {
      if (isRedisAvailable()) {
        return await redisClient.incr(key);
      } else {
        const current = parseInt(this.fallbackStorage.get(key) || '0');
        const newValue = current + 1;
        this.fallbackStorage.set(key, newValue.toString());
        return newValue;
      }
    } catch (error) {
      logger.error('Redis INCR operation failed', error as Error, { key });
      const current = parseInt(this.fallbackStorage.get(key) || '0');
      const newValue = current + 1;
      this.fallbackStorage.set(key, newValue.toString());
      return newValue;
    }
  }

  async expire(key: string, ttl: number): Promise<void> {
    try {
      if (isRedisAvailable()) {
        await redisClient.expire(key, ttl);
      } else {
        // Simulate TTL with setTimeout for fallback
        setTimeout(() => {
          this.fallbackStorage.delete(key);
        }, ttl * 1000);
      }
    } catch (error) {
      logger.error('Redis EXPIRE operation failed', error as Error, { key });
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      if (isRedisAvailable()) {
        const result = await redisClient.exists(key);
        return result === 1;
      } else {
        return this.fallbackStorage.has(key);
      }
    } catch (error) {
      logger.error('Redis EXISTS operation failed', error as Error, { key });
      return this.fallbackStorage.has(key);
    }
  }

  isConnected(): boolean {
    return isRedisAvailable();
  }
}

export const redisWrapper = new RedisWrapper();
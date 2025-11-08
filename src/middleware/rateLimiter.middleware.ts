import { Request, Response, NextFunction } from 'express';
import { redisWrapper } from '../utils/redis-wrapper';
import { RateLimitError } from '../utils/ErrorHandler';
import { logger } from '../services/LoggingService';

export interface RateLimitConfig {
  windowMs: number; // Time window in milliseconds
  maxRequests: number; // Maximum requests per window
  keyGenerator?: (req: Request) => string; // Custom key generator
  skipSuccessfulRequests?: boolean; // Don't count successful requests
  skipFailedRequests?: boolean; // Don't count failed requests
  message?: string; // Custom error message
}

export class RateLimiter {
  private config: RateLimitConfig;

  constructor(config: RateLimitConfig) {
    this.config = {
      keyGenerator: (req) => req.ip || 'unknown',
      message: 'Too many requests, please try again later',
      ...config
    };
  }

  middleware() {
    return async (req: Request, res: Response, next: NextFunction) => {
      try {
        const key = this.generateKey(req);
        const current = await this.getCurrentCount(key);
        
        if (current >= this.config.maxRequests) {
          const resetTime = await this.getResetTime(key);
          
          // Set rate limit headers
          res.set({
            'X-RateLimit-Limit': this.config.maxRequests.toString(),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': resetTime.toString(),
            'Retry-After': Math.ceil((resetTime - Date.now()) / 1000).toString()
          });

          logger.logSecurityEvent('rate_limit_exceeded', req.params?.userId, {
            ip: req.ip,
            key,
            current,
            limit: this.config.maxRequests
          });

          throw new RateLimitError(this.config.message!);
        }

        // Increment counter
        await this.incrementCounter(key);
        
        // Set rate limit headers
        const remaining = Math.max(0, this.config.maxRequests - current - 1);
        const resetTime = await this.getResetTime(key);
        
        res.set({
          'X-RateLimit-Limit': this.config.maxRequests.toString(),
          'X-RateLimit-Remaining': remaining.toString(),
          'X-RateLimit-Reset': resetTime.toString()
        });

        next();
      } catch (error) {
        next(error);
      }
    };
  }

  private generateKey(req: Request): string {
    const baseKey = this.config.keyGenerator!(req);
    return `rate_limit:${baseKey}:${Math.floor(Date.now() / this.config.windowMs)}`;
  }

  private async getCurrentCount(key: string): Promise<number> {
    try {
      const count = await redisWrapper.get(key);
      return count ? parseInt(count) : 0;
    } catch (error) {
      logger.error('Failed to get rate limit count', error as Error, { key });
      return 0; // Fail open
    }
  }

  private async incrementCounter(key: string): Promise<void> {
    try {
      await redisWrapper.incr(key);
      await redisWrapper.expire(key, Math.ceil(this.config.windowMs / 1000));
    } catch (error) {
      logger.error('Failed to increment rate limit counter', error as Error, { key });
    }
  }

  private async getResetTime(key: string): Promise<number> {
    try {
      // For fallback, just return window end time
      return Date.now() + this.config.windowMs;
    } catch (error) {
      return Date.now() + this.config.windowMs;
    }
  }
}

// Predefined rate limiters for different endpoints
export const rateLimiters = {
  // General API rate limiter
  general: new RateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    maxRequests: 1000, // 1000 requests per 15 minutes
    keyGenerator: (req) => req.ip || 'unknown'
  }),

  // Authentication rate limiter
  auth: new RateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    maxRequests: 5, // 5 login attempts per 15 minutes
    keyGenerator: (req) => `auth:${req.ip || 'unknown'}`,
    message: 'Too many authentication attempts, please try again later'
  }),

  // WhatsApp operations rate limiter
  whatsapp: new RateLimiter({
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 30, // 30 WhatsApp operations per minute
    keyGenerator: (req) => `whatsapp:${req.params.userId || 'unknown'}`,
    message: 'WhatsApp rate limit exceeded, please slow down'
  }),

  // Message sending rate limiter
  messaging: new RateLimiter({
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 20, // 20 messages per minute per user
    keyGenerator: (req) => `messaging:${req.params.userId}`,
    message: 'Message sending rate limit exceeded'
  }),

  // Campaign operations rate limiter
  campaign: new RateLimiter({
    windowMs: 60 * 60 * 1000, // 1 hour
    maxRequests: 10, // 10 campaign operations per hour
    keyGenerator: (req) => `campaign:${req.params.userId}`,
    message: 'Campaign operation rate limit exceeded'
  }),

  // File upload rate limiter
  upload: new RateLimiter({
    windowMs: 60 * 60 * 1000, // 1 hour
    maxRequests: 50, // 50 file uploads per hour
    keyGenerator: (req) => `upload:${req.params.userId}`,
    message: 'File upload rate limit exceeded'
  }),

  // Template operations rate limiter
  template: new RateLimiter({
    windowMs: 60 * 60 * 1000, // 1 hour
    maxRequests: 100, // 100 template operations per hour
    keyGenerator: (req) => `template:${req.params.userId}`,
    message: 'Template operation rate limit exceeded'
  })
};

// WhatsApp-specific rate limiter that respects WhatsApp's limits
export class WhatsAppRateLimiter {
  private static readonly WHATSAPP_LIMITS = {
    MESSAGES_PER_SECOND: 20,
    MESSAGES_PER_MINUTE: 1000,
    MESSAGES_PER_HOUR: 10000,
    MESSAGES_PER_DAY: 100000
  };

  static async checkMessageLimit(userId: string, phoneNumber?: string): Promise<boolean> {
    const keys = {
      perSecond: `wa_limit:${userId}:second:${Math.floor(Date.now() / 1000)}`,
      perMinute: `wa_limit:${userId}:minute:${Math.floor(Date.now() / 60000)}`,
      perHour: `wa_limit:${userId}:hour:${Math.floor(Date.now() / 3600000)}`,
      perDay: `wa_limit:${userId}:day:${Math.floor(Date.now() / 86400000)}`
    };

    try {
      // Get current counts using redisWrapper
      const counts = await Promise.all([
        redisWrapper.get(keys.perSecond).then(val => parseInt(val || '0')),
        redisWrapper.get(keys.perMinute).then(val => parseInt(val || '0')),
        redisWrapper.get(keys.perHour).then(val => parseInt(val || '0')),
        redisWrapper.get(keys.perDay).then(val => parseInt(val || '0'))
      ]);

      // Check limits
      if (counts[0] >= this.WHATSAPP_LIMITS.MESSAGES_PER_SECOND) return false;
      if (counts[1] >= this.WHATSAPP_LIMITS.MESSAGES_PER_MINUTE) return false;
      if (counts[2] >= this.WHATSAPP_LIMITS.MESSAGES_PER_HOUR) return false;
      if (counts[3] >= this.WHATSAPP_LIMITS.MESSAGES_PER_DAY) return false;

      return true;
    } catch (error) {
      logger.error('Failed to check WhatsApp rate limits', error as Error, { userId });
      return true; // Fail open
    }
  }

  static async incrementMessageCount(userId: string): Promise<void> {
    const keys = [
      { key: `wa_limit:${userId}:second:${Math.floor(Date.now() / 1000)}`, ttl: 1 },
      { key: `wa_limit:${userId}:minute:${Math.floor(Date.now() / 60000)}`, ttl: 60 },
      { key: `wa_limit:${userId}:hour:${Math.floor(Date.now() / 3600000)}`, ttl: 3600 },
      { key: `wa_limit:${userId}:day:${Math.floor(Date.now() / 86400000)}`, ttl: 86400 }
    ];

    try {
      // Increment counters using redisWrapper
      await Promise.all(keys.map(async ({ key, ttl }) => {
        await redisWrapper.incr(key);
        await redisWrapper.expire(key, ttl);
      }));
    } catch (error) {
      logger.error('Failed to increment WhatsApp message count', error as Error, { userId });
    }
  }

  static middleware() {
    return async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { userId } = req.params;
        const { phoneNumber } = req.body;

        if (!userId) {
          return next();
        }

        const canSend = await this.checkMessageLimit(userId, phoneNumber);
        
        if (!canSend) {
          logger.logSecurityEvent('whatsapp_rate_limit_exceeded', userId, {
            phoneNumber,
            endpoint: req.path
          });

          throw new RateLimitError('WhatsApp message rate limit exceeded');
        }

        // Increment counter after successful check
        res.on('finish', () => {
          if (res.statusCode < 400) {
            this.incrementMessageCount(userId);
          }
        });

        next();
      } catch (error) {
        next(error);
      }
    };
  }
}
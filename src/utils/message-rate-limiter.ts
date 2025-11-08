import { redisWrapper } from './redis-wrapper';

export class MessageRateLimiter {
  private static instance: MessageRateLimiter;
  
  static getInstance(): MessageRateLimiter {
    if (!MessageRateLimiter.instance) {
      MessageRateLimiter.instance = new MessageRateLimiter();
    }
    return MessageRateLimiter.instance;
  }

  async checkRateLimit(userId: string): Promise<{ allowed: boolean; resetTime?: number }> {
    const key = `msg_rate_limit:${userId}`;
    const windowMs = 60000; // 1 minute
    const maxMessages = 20; // 20 messages per minute (WhatsApp's rough limit)
    
    try {
      const current = await redisWrapper.get(key);
      const count = current ? parseInt(current) : 0;
      
      if (count >= maxMessages) {
        return { 
          allowed: false, 
          resetTime: Date.now() + windowMs 
        };
      }
      
      // Increment counter
      await redisWrapper.incr(key);
      if (count === 0) {
        // Set expiry only on first increment
        await redisWrapper.expire(key, Math.ceil(windowMs / 1000));
      }
      
      return { allowed: true };
    } catch (error) {
      console.error('Rate limit check failed:', error);
      // Fail open - allow the message if Redis is down
      return { allowed: true };
    }
  }

  async getRemainingMessages(userId: string): Promise<number> {
    const key = `msg_rate_limit:${userId}`;
    const maxMessages = 20;
    
    try {
      const current = await redisWrapper.get(key);
      const count = current ? parseInt(current) : 0;
      return Math.max(0, maxMessages - count);
    } catch (error) {
      return maxMessages; // Assume full quota if Redis is down
    }
  }
}

export const messageRateLimiter = MessageRateLimiter.getInstance();
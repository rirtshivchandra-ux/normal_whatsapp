import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { Message, MessageType, MessageStatus } from "../models/Message";
import { Repository } from "typeorm";

export class MessageController {
  private messageRepository: Repository<Message>;

  constructor() {
    this.messageRepository = AppDataSource.getRepository(Message);
  }

  /** ✅ Get messages for user */
  async getMessages(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const { 
        conversationId, 
        type, 
        status,
        isFromMe,
        isGroup,
        limit = '50', 
        offset = '0',
        startDate,
        endDate
      } = req.query;

      const queryBuilder = this.messageRepository.createQueryBuilder('message')
        .where('message.userId = :userId', { userId });

      // Apply filters
      if (conversationId) {
        queryBuilder.andWhere('message.conversationId = :conversationId', { conversationId });
      }

      if (type) {
        queryBuilder.andWhere('message.type = :type', { type });
      }

      if (status) {
        queryBuilder.andWhere('message.status = :status', { status });
      }

      if (isFromMe !== undefined) {
        queryBuilder.andWhere('message.isFromMe = :isFromMe', { isFromMe: isFromMe === 'true' });
      }

      if (isGroup !== undefined) {
        queryBuilder.andWhere('message.isGroup = :isGroup', { isGroup: isGroup === 'true' });
      }

      if (startDate) {
        queryBuilder.andWhere('message.timestamp >= :startDate', { startDate: new Date(startDate as string) });
      }

      if (endDate) {
        queryBuilder.andWhere('message.timestamp <= :endDate', { endDate: new Date(endDate as string) });
      }

      // Apply pagination and ordering
      queryBuilder
        .orderBy('message.timestamp', 'DESC')
        .limit(parseInt(limit as string))
        .offset(parseInt(offset as string));

      const messages = await queryBuilder.getMany();
      const total = await queryBuilder.getCount();

      res.status(200).json({
        success: true,
        message: "Messages retrieved successfully",
        data: messages,
        pagination: {
          total,
          limit: parseInt(limit as string),
          offset: parseInt(offset as string),
          hasMore: total > parseInt(offset as string) + messages.length
        }
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Get single message */
  async getMessage(req: Request, res: Response): Promise<void> {
    try {
      const { userId, messageId } = req.params;
      
      const message = await this.messageRepository.findOne({
        where: { id: messageId, userId }
      });

      if (!message) {
        res.status(404).json({
          success: false,
          message: "Message not found",
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: "Message retrieved successfully",
        data: message,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Get conversation messages */
  async getConversationMessages(req: Request, res: Response): Promise<void> {
    try {
      const { userId, phoneNumber } = req.params;
      const { limit = '50', offset = '0', before } = req.query;

      const queryBuilder = this.messageRepository.createQueryBuilder('message')
        .where('message.userId = :userId', { userId })
        .andWhere('(message.from = :phoneNumber OR message.to = :phoneNumber)', { phoneNumber });

      if (before) {
        queryBuilder.andWhere('message.timestamp < :before', { before: new Date(before as string) });
      }

      queryBuilder
        .orderBy('message.timestamp', 'DESC')
        .limit(parseInt(limit as string))
        .offset(parseInt(offset as string));

      const messages = await queryBuilder.getMany();
      const total = await queryBuilder.getCount();

      res.status(200).json({
        success: true,
        message: "Conversation messages retrieved successfully",
        data: messages.reverse(), // Reverse to show oldest first
        pagination: {
          total,
          limit: parseInt(limit as string),
          offset: parseInt(offset as string),
          hasMore: total > parseInt(offset as string) + messages.length
        }
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Get message statistics */
  async getMessageStats(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const { startDate, endDate } = req.query;

      const queryBuilder = this.messageRepository.createQueryBuilder('message')
        .where('message.userId = :userId', { userId });

      if (startDate) {
        queryBuilder.andWhere('message.timestamp >= :startDate', { startDate: new Date(startDate as string) });
      }

      if (endDate) {
        queryBuilder.andWhere('message.timestamp <= :endDate', { endDate: new Date(endDate as string) });
      }

      const stats = await queryBuilder
        .select([
          'COUNT(*) as total',
          'COUNT(CASE WHEN message.isFromMe = true THEN 1 END) as sent',
          'COUNT(CASE WHEN message.isFromMe = false THEN 1 END) as received',
          'COUNT(CASE WHEN message.type = :textType THEN 1 END) as textMessages',
          'COUNT(CASE WHEN message.type IN (:...mediaTypes) THEN 1 END) as mediaMessages',
          'COUNT(CASE WHEN message.isGroup = true THEN 1 END) as groupMessages',
          'COUNT(CASE WHEN message.status = :deliveredStatus THEN 1 END) as delivered',
          'COUNT(CASE WHEN message.status = :readStatus THEN 1 END) as read'
        ])
        .setParameters({
          textType: MessageType.TEXT,
          mediaTypes: [MessageType.IMAGE, MessageType.VIDEO, MessageType.AUDIO, MessageType.DOCUMENT],
          deliveredStatus: MessageStatus.DELIVERED,
          readStatus: MessageStatus.READ
        })
        .getRawOne();

      // Convert string numbers to integers
      Object.keys(stats).forEach(key => {
        stats[key] = parseInt(stats[key]) || 0;
      });

      res.status(200).json({
        success: true,
        message: "Message statistics retrieved successfully",
        data: stats,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Search messages */
  async searchMessages(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const { query, type, limit = '50', offset = '0' } = req.query;

      if (!query) {
        res.status(400).json({
          success: false,
          message: "Search query is required",
        });
        return;
      }

      const queryBuilder = this.messageRepository.createQueryBuilder('message')
        .where('message.userId = :userId', { userId });

      // Search in message content
      if (type === MessageType.TEXT) {
        queryBuilder.andWhere("message.content->>'text' ILIKE :query", { query: `%${query}%` });
      } else {
        queryBuilder.andWhere(
          "(message.content->>'text' ILIKE :query OR message.content->>'caption' ILIKE :query)",
          { query: `%${query}%` }
        );
      }

      if (type) {
        queryBuilder.andWhere('message.type = :type', { type });
      }

      queryBuilder
        .orderBy('message.timestamp', 'DESC')
        .limit(parseInt(limit as string))
        .offset(parseInt(offset as string));

      const messages = await queryBuilder.getMany();
      const total = await queryBuilder.getCount();

      res.status(200).json({
        success: true,
        message: "Messages found successfully",
        data: messages,
        pagination: {
          total,
          limit: parseInt(limit as string),
          offset: parseInt(offset as string),
          hasMore: total > parseInt(offset as string) + messages.length
        }
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Delete message */
  async deleteMessage(req: Request, res: Response): Promise<void> {
    try {
      const { userId, messageId } = req.params;
      
      const result = await this.messageRepository.delete({
        id: messageId,
        userId
      });

      if (result.affected === 0) {
        res.status(404).json({
          success: false,
          message: "Message not found",
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: "Message deleted successfully",
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Mark messages as read */
  async markAsRead(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const { messageIds, conversationId } = req.body;

      let queryBuilder = this.messageRepository.createQueryBuilder()
        .update(Message)
        .set({ 
          status: MessageStatus.READ,
          readAt: new Date()
        })
        .where('userId = :userId', { userId });

      if (messageIds && Array.isArray(messageIds)) {
        queryBuilder.andWhere('id IN (:...messageIds)', { messageIds });
      } else if (conversationId) {
        queryBuilder.andWhere('conversationId = :conversationId', { conversationId });
      } else {
        res.status(400).json({
          success: false,
          message: "Either messageIds or conversationId is required",
        });
        return;
      }

      const result = await queryBuilder.execute();

      res.status(200).json({
        success: true,
        message: "Messages marked as read successfully",
        data: {
          updatedCount: result.affected
        }
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }
}
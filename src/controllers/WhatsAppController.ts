import { Request, Response } from "express";
import { WhatsAppService } from "../services/WhatsAppService";
import { connectionLogic } from "../services/connection";
import { AppDataSource } from "../config/data-source";
import { User } from "../models/User";
import { 
  CreateSessionDto, 
  SendTextMessageDto, 
  SendMediaMessageDto, 
  SendInteractiveMessageDto,
  SendLocationMessageDto,
  SendContactMessageDto,
  SendReactionDto,
  SyncOptionsDto,
  SyncHistoryDto,
  CheckWhatsAppNumberDto,
  GetProfilePictureDto,
  GetBusinessProfileDto
} from "../dtos/whatsapp.dto";
import { validate } from "class-validator";
import { plainToClass } from "class-transformer";


export class WhatsAppController {
  private whatsappService: WhatsAppService;


  constructor() {
    this.whatsappService = new WhatsAppService();
  }

  /** ✅ Create or reconnect WhatsApp session */
  async login(req: Request, res: Response): Promise<void> {
    try {
      const { userId, deviceName, platform } = req.body;

      if (!userId) {
        res.status(400).json({ success: false, message: "User ID is required" });
        return;
      }

      // Check if user exists
      const userRepo = AppDataSource.getRepository(User);
      const user = await userRepo.findOne({ where: { id: userId } });

      if (!user) {
        res.status(404).json({ success: false, message: "User not found" });
        return;
      }

      const deviceInfo = {
        deviceName: deviceName || "Node Server",
        platform: platform || "Backend",
      };

      const result = await this.whatsappService.createSession(userId, deviceInfo);

      res.status(200).json({
        success: true,
        message: "WhatsApp session creation started",
        data: {
          userId: user.id,
          sessionId: result.sessionId,
          status: "initializing",
          instructions: {
            qr: "GET /api/whatsapp/qr/:userId",
            status: "GET /api/whatsapp/status/:userId",
          },
        },
      });
    } catch (error: any) {
      console.error("Create session error:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to create session",
      });
    }
  }

  /** ✅ Retrieve current QR Code */
  async getQR(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const status = await this.whatsappService.getSessionStatus(userId);

      if (!status) {
        res.status(404).json({
          success: false,
          message: "No active WhatsApp session found",
          data: { userId, suggestion: "Create a session first using POST /api/whatsapp/login" },
        });
        return;
      }

      if (status.qrCode) {
        res.status(200).json({
          success: true,
          message: "QR code retrieved successfully",
          data: {
            userId,
            qrCode: status.qrCode,
            status: status.status,
            instructions: "Scan this QR code in WhatsApp → Linked Devices",
          },
        });
        return;
      }

      if (status.status === "connecting" || status.status === "initializing") {
        res.status(202).json({
          success: false,
          message: "QR code not ready yet",
          data: { userId, status: status.status, suggestion: "Try again in a few seconds" },
        });
        return;
      }

      if (status.status === "failed") {
        res.status(500).json({
          success: false,
          message: "Session failed",
          data: { userId, error: status.error, suggestion: "Try creating a new session" },
        });
        return;
      }

      res.status(200).json({
        success: false,
        message: `Session is in ${status.status} state`,
        data: { userId, status: status.status },
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
        data: { userId: req.params.userId },
      });
    }
  }

  /** ✅ Get session status */
  async getStatus(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const status = await this.whatsappService.getSessionStatus(userId);

      if (!status) {
        res.status(404).json({
          success: false,
          message: "No session found for this user",
          data: { userId, suggestion: "Create a session using POST /api/whatsapp/login" },
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: "Session status retrieved",
        data: {
          userId,
          sessionId: status.sessionId,
          status: status.status,
          createdAt: status.createdAt,
          updatedAt: status.updatedAt,
          lastActive: status.lastActive,
          retryCount: status.retryCount,
          error: status.error,
          hasQR: !!status.qrCode,
          nextRetryAt: status.nextRetryAt,
          deviceInfo: status.deviceInfo,
        },
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
        data: { userId: req.params.userId },
      });
    }
  }

  /** ✅ Get all sessions for user */
  async getSessions(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const sessions = await this.whatsappService.getAllSessions(userId);

      res.status(200).json({
        success: true,
        message: "Sessions retrieved",
        data: sessions,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Send a text message */
  async sendMessage(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const { phoneNumber, message } = req.body;

      if (!phoneNumber || !message) {
        res.status(400).json({
          success: false,
          message: "Phone number and message are required",
        });
        return;
      }

      const result = await this.whatsappService.sendMessage(userId, phoneNumber, message);

      res.status(200).json({
        success: true,
        message: "Message sent successfully",
        data: result,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Send media (image, video, doc, audio) */
  async sendMedia(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const mediaDto = plainToClass(SendMediaMessageDto, req.body);
      
      const errors = await validate(mediaDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      const result = await this.whatsappService.sendMediaMessage(userId, mediaDto.phoneNumber, mediaDto.media);

      res.status(200).json({
        success: true,
        message: "Media sent successfully",
        data: result,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Send interactive message (buttons or list) */
  async sendInteractive(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const interactiveDto = plainToClass(SendInteractiveMessageDto, req.body);
      
      const errors = await validate(interactiveDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      const result = await this.whatsappService.sendInteractiveMessage(
        userId, 
        interactiveDto.phoneNumber, 
        interactiveDto.interactive
      );

      res.status(200).json({
        success: true,
        message: "Interactive message sent successfully",
        data: result,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Send location message */
  async sendLocation(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const locationDto = plainToClass(SendLocationMessageDto, req.body);
      
      const errors = await validate(locationDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      const result = await this.whatsappService.sendLocationMessage(
        userId, 
        locationDto.phoneNumber, 
        locationDto.location
      );

      res.status(200).json({
        success: true,
        message: "Location sent successfully",
        data: result,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Send contact message */
  async sendContact(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const contactDto = plainToClass(SendContactMessageDto, req.body);
      
      const errors = await validate(contactDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      const result = await this.whatsappService.sendContactMessage(
        userId, 
        contactDto.phoneNumber, 
        contactDto.contact
      );

      res.status(200).json({
        success: true,
        message: "Contact sent successfully",
        data: result,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Send reaction to message */
  async sendReaction(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const reactionDto = plainToClass(SendReactionDto, req.body);
      
      const errors = await validate(reactionDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      const result = await this.whatsappService.sendReaction(
        userId, 
        reactionDto.phoneNumber, 
        reactionDto.messageId,
        reactionDto.emoji
      );

      res.status(200).json({
        success: true,
        message: "Reaction sent successfully",
        data: result,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Logout (delete auth & status files) */
  async logout(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const result = await this.whatsappService.disconnectSession(userId);

      res.status(200).json({
        success: true,
        message: "Session disconnected successfully",
        data: result,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Reset user's auth state (clean up corrupted session) */
  async resetAuthState(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      
      console.log(`🔄 Resetting auth state for user ${userId}`);
      const result = await this.whatsappService.resetUserAuthState(userId);

      if (result.success) {
        res.status(200).json({
          success: true,
          message: "Auth state reset successfully. Please login again to create a new session.",
          data: result,
        });
      } else {
        res.status(500).json({
          success: false,
          message: `Failed to reset auth state: ${result.error}`,
        });
      }
    } catch (error: any) {
      console.error(`❌ Error resetting auth state:`, error);
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Sync chats */
  async syncChats(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const syncOptions = plainToClass(SyncOptionsDto, req.query);
      
      const result = await this.whatsappService.syncChats(userId, {
        limit: syncOptions.limit,
        before: syncOptions.before ? new Date(syncOptions.before) : undefined
      });

      res.status(200).json({
        success: true,
        message: "Chats synced successfully",
        data: result,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Sync contacts */
  async syncContacts(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const result = await this.whatsappService.syncContacts(userId);

      res.status(200).json({
        success: true,
        message: "Contacts synced successfully",
        data: result,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Sync groups */
  async syncGroups(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const result = await this.whatsappService.syncGroups(userId);

      res.status(200).json({
        success: true,
        message: "Groups synced successfully",
        data: result,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Sync message history */
  async syncHistory(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const historyDto = plainToClass(SyncHistoryDto, req.body);
      
      const errors = await validate(historyDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      const result = await this.whatsappService.syncHistory(userId, historyDto.chatId, {
        limit: historyDto.limit,
        before: historyDto.before
      });

      res.status(200).json({
        success: true,
        message: "Message history synced successfully",
        data: result,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Check if phone number is on WhatsApp */
  async checkWhatsAppNumber(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const checkDto = plainToClass(CheckWhatsAppNumberDto, req.body);
      
      const errors = await validate(checkDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      const isOnWhatsApp = await this.whatsappService.checkWhatsAppNumber(userId, checkDto.phoneNumber);

      res.status(200).json({
        success: true,
        message: "Phone number checked successfully",
        data: {
          phoneNumber: checkDto.phoneNumber,
          isOnWhatsApp
        },
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Get profile picture */
  async getProfilePicture(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const profileDto = plainToClass(GetProfilePictureDto, req.body);
      
      const errors = await validate(profileDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      const profilePicUrl = await this.whatsappService.getProfilePicture(userId, profileDto.phoneNumber);

      res.status(200).json({
        success: true,
        message: "Profile picture retrieved successfully",
        data: {
          phoneNumber: profileDto.phoneNumber,
          profilePicture: profilePicUrl
        },
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Get business profile */
  async getBusinessProfile(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const businessDto = plainToClass(GetBusinessProfileDto, req.body);
      
      const errors = await validate(businessDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      const businessProfile = await this.whatsappService.getBusinessProfile(userId, businessDto.phoneNumber);

      res.status(200).json({
        success: true,
        message: "Business profile retrieved successfully",
        data: {
          phoneNumber: businessDto.phoneNumber,
          businessProfile
        },
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Cleanup session conflicts */
  async cleanupSession(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;

      // Force disconnect and cleanup
      await this.whatsappService.disconnectSession(userId);
      
      // Wait a bit then create fresh session
      setTimeout(async () => {
        try {
          await this.whatsappService.createSession(userId);
        } catch (error) {
          console.error(`Failed to recreate session for ${userId}:`, error);
        }
      }, 5000);

      res.status(200).json({
        success: true,
        message: "Session cleanup initiated. New session will be created in 5 seconds.",
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }


  async reStoreSession(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;

      // Force disconnect and cleanup
      await connectionLogic(userId)

      res.status(200).json({
        success: true,
        message: "session done",
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }
}

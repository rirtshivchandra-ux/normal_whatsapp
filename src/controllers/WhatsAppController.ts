import { Request, Response } from "express";
import { WhatsAppService } from "../services/WhatsAppService";
import { AppDataSource } from "../config/data-source";
import { User } from "../models/User";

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
      const { phoneNumber, media } = req.body;

      if (!phoneNumber || !media) {
        res.status(400).json({
          success: false,
          message: "Phone number and media are required",
        });
        return;
      }

      const result = await this.whatsappService.sendMediaMessage(userId, phoneNumber, media);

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
}

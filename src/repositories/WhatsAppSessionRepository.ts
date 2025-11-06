import { AppDataSource } from "../config/data-source";
import { WhatsAppSession } from "../models/WhatsAppSession";

export class WhatsAppSessionRepository {
  private repository = AppDataSource.getRepository(WhatsAppSession);

  async create(userId: string, sessionId: string, deviceInfo?: any): Promise<WhatsAppSession> {
    const session = this.repository.create({
      userId,
      sessionId,
      deviceName: deviceInfo?.deviceName,
      platform: deviceInfo?.platform,
    });
    return await this.repository.save(session);
  }

  async findByUserId(userId: string): Promise<WhatsAppSession | null> {
    return await this.repository.findOne({
      where: { userId, isActive: true },
      order: { lastActive: "DESC" },
    });
  }

  async findBySessionId(sessionId: string): Promise<WhatsAppSession | null> {
    return await this.repository.findOne({
      where: { sessionId },
    });
  }

  async updateCreds(sessionId: string, creds: any): Promise<void> {
    await this.repository.update(
      { sessionId },
      { creds: JSON.stringify(creds), updatedAt: new Date() }
    );
  }

  async updateKeys(sessionId: string, keys: any): Promise<void> {
    await this.repository.update(
      { sessionId },
      { keys: JSON.stringify(keys), updatedAt: new Date() }
    );
  }

  async updateLastActive(sessionId: string): Promise<void> {
    await this.repository.update(
      { sessionId },
      { lastActive: new Date() }
    );
  }

  async deactivate(sessionId: string): Promise<void> {
    await this.repository.update(
      { sessionId },
      { isActive: false, updatedAt: new Date() }
    );
  }

  async deactivateAllByUserId(userId: string): Promise<void> {
    await this.repository.update(
      { userId },
      { isActive: false, updatedAt: new Date() }
    );
  }

  async delete(sessionId: string): Promise<void> {
    await this.repository.delete({ sessionId });
  }

  async getAllByUserId(userId: string): Promise<WhatsAppSession[]> {
    return await this.repository.find({
      where: { userId },
      order: { lastActive: "DESC" },
    });
  }

  async findAllActive(): Promise<WhatsAppSession[]> {
    return await this.repository.find({
      where: { isActive: true },
    });
  }
}

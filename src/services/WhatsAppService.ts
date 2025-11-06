import pino from "pino";
import * as fs from "fs/promises";
import * as path from "path";
import qrcode from "qrcode-terminal";
import { Boom } from "@hapi/boom";

/** Lazy import Baileys (ESM-friendly) */
async function loadBaileys() {
  return await import("@whiskeysockets/baileys");
}

/** Session status structure */
interface SessionStatus {
  sessionId: string;
  userId: string;
  status: "initializing" | "connecting" | "qr_ready" | "connected" | "failed" | "disconnected";
  qrCode?: string;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
  lastActive?: Date;
  retryCount: number;
  nextRetryAt?: Date;
  deviceInfo?: {
    deviceName?: string;
    platform?: string;
  };
}

interface ActiveSession {
  socket: any;
  sessionId: string;
  userId: string;
  status: SessionStatus;
}

export class WhatsAppService {
  private activeSessions: Map<string, ActiveSession> = new Map();
  private sessionStatusDir = "./data/session-status";
  private authDir = "./data/auth";

  constructor() {
    this.ensureDirectories();
    this.restoreSessions();
  }

  /** Ensure directories exist */
  private async ensureDirectories() {
    await fs.mkdir(this.sessionStatusDir, { recursive: true });
    await fs.mkdir(this.authDir, { recursive: true });
  }

  /** Load saved sessions from disk and reconnect them automatically */
  private async restoreSessions() {
    try {
      const files = await fs.readdir(this.sessionStatusDir);
      for (const file of files) {
        if (file.endsWith(".json")) {
          const data = JSON.parse(await fs.readFile(path.join(this.sessionStatusDir, file), "utf-8"));
          if (data.status === "connected" || data.status === "disconnected") {
            console.log(`🔁 Restoring session for user ${data.userId}...`);
            this.reconnectSession(data.userId);
          }
        }
      }
    } catch (error) {
      console.error("Failed to restore sessions:", error);
    }
  }

  /** Save session status to disk */
  private async saveSessionStatus(status: SessionStatus): Promise<void> {
    const filePath = path.join(this.sessionStatusDir, `${status.sessionId}.json`);
    await fs.writeFile(filePath, JSON.stringify(status, null, 2));
  }

  /** Update an existing session */
  private async updateSessionStatus(sessionId: string, updates: Partial<SessionStatus>) {
    try {
      const filePath = path.join(this.sessionStatusDir, `${sessionId}.json`);
      const data = JSON.parse(await fs.readFile(filePath, "utf-8"));
      const updated = { ...data, ...updates, updatedAt: new Date() };
      await this.saveSessionStatus(updated);
    } catch {
      console.warn(`⚠️ Failed to update session file for ${sessionId}`);
    }
  }

  /** Load session status */
  private async loadSessionStatus(sessionId: string): Promise<SessionStatus | null> {
    try {
      const file = path.join(this.sessionStatusDir, `${sessionId}.json`);
      const data = await fs.readFile(file, "utf-8");
      return JSON.parse(data);
    } catch {
      return null;
    }
  }

  /** Create a new WhatsApp session */
  async createSession(userId: string, deviceInfo?: any): Promise<{ sessionId: string; qrCode?: string | null }> {
    const { useMultiFileAuthState, fetchLatestBaileysVersion, Browsers, default: makeWASocket } = await loadBaileys();

    const sessionId = `session_${userId}`;
    const authPath = path.join(this.authDir, sessionId);
    // ✅ FIX: create folder before using it
    await fs.mkdir(authPath, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(authPath);
    const { version } = await fetchLatestBaileysVersion();

    console.log(`🟢 Creating new WhatsApp session for ${userId} (v${version.join(".")})`);

    const status: SessionStatus = {
      sessionId,
      userId,
      status: "connecting",
      createdAt: new Date(),
      updatedAt: new Date(),
      retryCount: 0,
      deviceInfo,
    };
    await this.saveSessionStatus(status);

    const socket = makeWASocket({
      version,
      logger: pino({ level: "silent" }),
      auth: state,
      browser: Browsers.appropriate("Desktop"),
      printQRInTerminal: false,
    });

    socket.ev.on("creds.update", saveCreds);
    this.handleConnectionEvents(socket, sessionId, userId, saveCreds);

    this.activeSessions.set(userId, { socket, sessionId, userId, status });
    return { sessionId };
  }

  /** Restore an existing session from disk */
  private async reconnectSession(userId: string) {
    const { useMultiFileAuthState, fetchLatestBaileysVersion, Browsers, default: makeWASocket } = await loadBaileys();

    const sessionId = `session_${userId}`;
    const authPath = path.join(this.authDir, sessionId);

    try {
      const { state, saveCreds } = await useMultiFileAuthState(authPath);
      const { version } = await fetchLatestBaileysVersion();

      const socket = makeWASocket({
        version,
        logger: pino({ level: "silent" }),
        auth: state,
        browser: Browsers.appropriate("Server"),
        printQRInTerminal: false,
      });

      socket.ev.on("creds.update", saveCreds);
      this.handleConnectionEvents(socket, sessionId, userId, saveCreds);

      const existingStatus = (await this.loadSessionStatus(sessionId)) || {
        sessionId,
        userId,
        status: "connecting",
        createdAt: new Date(),
        updatedAt: new Date(),
        retryCount: 0,
      };

      this.activeSessions.set(userId, { socket, sessionId, userId, status: existingStatus });
      console.log(`✅ Session reconnected for user ${userId}`);
    } catch (error) {
      console.error(`⚠️ Failed to reconnect session for ${userId}:`, error);
      await this.updateSessionStatus(sessionId, { status: "failed", error: String(error) });
    }
  }

  /** Handle connection lifecycle */
  private handleConnectionEvents(socket: any, sessionId: string, userId: string, saveCreds: () => Promise<void>) {
    socket.ev.on("connection.update", async (update: any) => {
      const { connection, qr, lastDisconnect } = update;

      if (qr) {
        console.log(`🔳 Scan QR for user ${userId}`);
        qrcode.generate(qr, { small: true });
        await this.updateSessionStatus(sessionId, { status: "qr_ready", qrCode: qr });
      }

      if (connection === "open") {
        console.log(`✅ WhatsApp connected for ${userId}`);
        await this.updateSessionStatus(sessionId, { status: "connected", lastActive: new Date() });
      }

      if (connection === "close") {
        const reason = (lastDisconnect?.error as Boom)?.message || "Stream closed";
        console.log(`❌ Disconnected for ${userId}: ${reason}`);

        await this.updateSessionStatus(sessionId, { status: "disconnected", error: reason });

        // Try reconnect after 5s
        setTimeout(() => this.reconnectSession(userId), 5000);
      }
    });
  }

  /** Send a text message */
  async sendMessage(userId: string, phone: string, message: string) {
    const active = this.activeSessions.get(userId);
    if (!active) throw new Error("No active session found for this user");

    const jid = phone.includes("@s.whatsapp.net") ? phone : `${phone}@s.whatsapp.net`;
    await active.socket.sendMessage(jid, { text: message });

    await this.updateSessionStatus(active.sessionId, { lastActive: new Date() });
    console.log(`📨 Message sent to ${phone}`);
    return { success: true, message: "Message sent successfully" };
  }

  /** Send media (image, video, audio, document) */
  async sendMediaMessage(userId: string, phone: string, media: any) {
    const active = this.activeSessions.get(userId);
    if (!active) throw new Error("No active session found");

    const jid = phone.includes("@s.whatsapp.net") ? phone : `${phone}@s.whatsapp.net`;
    const msg: any = {};

    if (media.type === "image") msg.image = { url: media.url }, media.caption && (msg.caption = media.caption);
    if (media.type === "video") msg.video = { url: media.url }, media.caption && (msg.caption = media.caption);
    if (media.type === "audio") msg.audio = { url: media.url };
    if (media.type === "document") msg.document = { url: media.url };

    await active.socket.sendMessage(jid, msg);
    await this.updateSessionStatus(active.sessionId, { lastActive: new Date() });

    console.log(`📎 Media sent to ${phone}`);
    return { success: true, message: "Media sent successfully" };
  }

  /** Disconnect and cleanup a session */
  async disconnectSession(userId: string) {
    const active = this.activeSessions.get(userId);
    if (!active) throw new Error("No active session found");

    try {
      await active.socket.logout();
      this.activeSessions.delete(userId);
      await this.updateSessionStatus(active.sessionId, { status: "disconnected" });
      console.log(`🧹 Session disconnected for ${userId}`);
      return { success: true, message: "Session disconnected" };
    } catch (error: any) {
      throw new Error(`Failed to disconnect: ${error.message}`);
    }
  }

  /** Get single session status */
  async getSessionStatus(userId: string): Promise<SessionStatus | null> {
    const active = this.activeSessions.get(userId);
    if (active) return this.loadSessionStatus(active.sessionId);
    const file = path.join(this.sessionStatusDir, `session_${userId}.json`);
    try {
      const data = await fs.readFile(file, "utf-8");
      return JSON.parse(data);
    } catch {
      return null;
    }
  }

  /** Get all sessions for a user */
  async getAllSessions(userId: string): Promise<SessionStatus[]> {
    const files = await fs.readdir(this.sessionStatusDir);
    const sessions: SessionStatus[] = [];

    for (const file of files) {
      if (file.startsWith(`session_${userId}`)) {
        const data = JSON.parse(await fs.readFile(path.join(this.sessionStatusDir, file), "utf-8"));
        sessions.push(data);
      }
    }

    return sessions.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }
}

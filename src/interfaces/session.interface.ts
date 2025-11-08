/** Session status structure */
export interface SessionStatus {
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

export interface ActiveSession {
  socket: any;
  sessionId: string;
  userId: string;
  status: SessionStatus;
}
import "reflect-metadata";
import { createServer } from 'http';
import { AppDataSource } from "./config/data-source";
import app from "./app";
import { SignalRService } from "./services/SignalRService";

const PORT = process.env.PORT || 3000;

// Create HTTP server
const httpServer = createServer(app);

// Initialize SignalR service
const signalRService = new SignalRService(httpServer);

// Make SignalR service available globally
(global as any).signalRService = signalRService;

AppDataSource.initialize()
  .then(() => {
    console.log("✅ Database connected successfully");
    
    httpServer.listen(PORT, () => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
      console.log(`📡 SignalR service initialized`);
      console.log(`🔌 WebSocket endpoint: ws://localhost:${PORT}/socket.io/`);
    });
  })
  .catch((error) => console.error("❌ Error connecting to DB:", error));

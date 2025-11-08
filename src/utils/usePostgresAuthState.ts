import { Repository } from "typeorm";
import { WhatsAppSession } from "../models/WhatsAppSession";
import { AppDataSource } from "../config/data-source";

/**
 * ✅ Custom PostgreSQL Auth State for Baileys
 */
export async function usePostgresAuthState(userId: string) {
  try {
    // Dynamically import Baileys ESM module
    const baileys = await import("@whiskeysockets/baileys");
    const { initAuthCreds, BufferJSON, proto } = baileys;

    const sessionRepo: Repository<WhatsAppSession> =
      AppDataSource.getRepository(WhatsAppSession);

    // Load existing session from DB (if any)
    let session = await sessionRepo.findOne({ where: { userId } });

    if (!session) {
      console.log(`🆕 Creating new session record for user ${userId}`);
      session = sessionRepo.create({
        userId,
        connectionState: "initializing" as any,
        retryCount: 0,
      });
      await sessionRepo.save(session);
    } else {
      console.log(`📂 Found existing session record for user ${userId}`);
    }

  const writeData = async (key: string, data: any) => {
    const serialized = JSON.stringify(data, BufferJSON.replacer);
    
    // Store all keys in the 'keys' column as a JSON object
    const record = await sessionRepo.findOne({ where: { userId } });
    const existingKeys = record?.keys ? JSON.parse(record.keys) : {};
    existingKeys[key] = serialized;
    
    await sessionRepo.update({ userId }, { 
      keys: JSON.stringify(existingKeys), 
      lastActive: new Date() 
    });
  };

  const readData = async (key: string) => {
    const record = await sessionRepo.findOne({ where: { userId } });
    if (!record || !record.keys) return null;

    try {
      const keysData = JSON.parse(record.keys);
      const raw = keysData[key];
      return raw ? JSON.parse(raw, BufferJSON.reviver) : null;
    } catch (error) {
      console.error(`Error reading key ${key} for user ${userId}:`, error);
      return null;
    }
  };

  const removeData = async (key: string) => {
    const record = await sessionRepo.findOne({ where: { userId } });
    if (!record || !record.keys) return;
    
    try {
      const keysData = JSON.parse(record.keys);
      delete keysData[key];
      await sessionRepo.update({ userId }, { keys: JSON.stringify(keysData) });
    } catch (error) {
      console.error(`Error removing key ${key} for user ${userId}:`, error);
    }
  };

  // Load credentials from the dedicated creds column
  const loadCreds = async () => {
    const record = await sessionRepo.findOne({ where: { userId } });
    if (!record || !record.creds) return null;
    
    try {
      return JSON.parse(record.creds, BufferJSON.reviver);
    } catch (error) {
      console.error(`Error loading creds for user ${userId}:`, error);
      return null;
    }
  };

  const creds = (await loadCreds()) || initAuthCreds();

  const state = {
    creds,
    keys: {
      get: async (type: string, ids: string[]) => {
        const data: any = {};
        await Promise.all(
          ids.map(async (id) => {
            const value = await readData(`${type}-${id}`);
            data[id] = value
              ? type === "app-state-sync-key"
                ? proto.Message.AppStateSyncKeyData.fromObject(value)
                : value
              : null;
          })
        );
        return data;
      },
      set: async (data: any) => {
        const tasks: Promise<void>[] = [];
        for (const category of Object.keys(data)) {
          for (const id of Object.keys(data[category])) {
            const value = data[category][id];
            const key = `${category}-${id}`;
            if (value) tasks.push(writeData(key, value));
            else tasks.push(removeData(key));
          }
        }
        await Promise.all(tasks);
      },
    },
  };

  const saveCreds = async () => {
    const serialized = JSON.stringify(state.creds, BufferJSON.replacer);
    await sessionRepo.update({ userId }, { 
      creds: serialized, 
      lastActive: new Date() 
    });
  };

    return { state, saveCreds };
  } catch (error) {
    console.error(`❌ Error setting up PostgreSQL auth state for user ${userId}:`, error);
    throw new Error(`Failed to initialize auth state: ${error}`);
  }
}

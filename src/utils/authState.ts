import { initAuthCreds, proto, BufferJSON } from "@whiskeysockets/baileys";
import { WhatsAppSessionRepository } from "../repositories/WhatsAppSessionRepository";

export interface AuthState {
  creds: any;
  keys: any;
}

export const usePostgreSQLAuthState = async (
  sessionId: string,
  sessionRepo: WhatsAppSessionRepository
) => {
  const session = await sessionRepo.findBySessionId(sessionId);

  let creds: any;
  let keys: any = {};

  if (session && session.creds) {
    creds = JSON.parse(session.creds);
    if (session.keys) {
      keys = JSON.parse(session.keys);
    }
  } else {
    creds = initAuthCreds();
  }

  const saveCreds = async () => {
    await sessionRepo.updateCreds(sessionId, creds);
  };

  const saveKeys = async () => {
    await sessionRepo.updateKeys(sessionId, keys);
  };

  return {
    state: {
      creds,
      keys: {
        get: (type: string, ids: string[]) => {
          const data: any = {};
          ids.forEach((id) => {
            let value = keys[`${type}-${id}`];
            if (value) {
              if (type === "app-state-sync-key") {
                value = proto.Message.AppStateSyncKeyData.fromObject(value);
              }
              data[id] = value;
            }
          });
          return data;
        },
        set: async (data: any) => {
          for (const category in data) {
            for (const id in data[category]) {
              const value = data[category][id];
              const key = `${category}-${id}`;
              if (value) {
                keys[key] = value;
              } else {
                delete keys[key];
              }
            }
          }
          await saveKeys();
        },
      },
    },
    saveCreds,
  };
};

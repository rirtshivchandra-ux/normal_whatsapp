# Fix: "Property device-list-xxx was not found in WhatsAppSession" Error

## 🔍 Problem
The error occurs because the old code was trying to create dynamic database columns for each Baileys auth key, but the database schema only has `creds` and `keys` columns.

## ✅ Solution Applied
The code has been updated to properly store all auth keys in the existing `keys` column as a JSON object.

## 🚀 Steps to Fix Your Current Session

### Option 1: Using the API Endpoint (Recommended)

1. **Reset the corrupted session:**
   ```bash
   curl -X POST http://localhost:3000/api/wa/reset/9e13b576-da99-48fd-bef9-505b51923f30
   ```

2. **Restart your server:**
   ```bash
   # Stop the current server (Ctrl+C)
   # Then start it again
   npm run dev
   ```

3. **Create a new session:**
   ```bash
   curl -X POST http://localhost:3000/api/wa/login \
     -H "Content-Type: application/json" \
     -d '{
       "userId": "9e13b576-da99-48fd-bef9-505b51923f30",
       "deviceName": "My Device",
       "platform": "Server"
     }'
   ```

4. **Get the QR code:**
   ```bash
   curl http://localhost:3000/api/wa/qr/9e13b576-da99-48fd-bef9-505b51923f30
   ```

5. **Scan the QR code with WhatsApp**

6. **Try sending a message again:**
   ```bash
   curl -X POST http://localhost:3000/api/wa/send/9e13b576-da99-48fd-bef9-505b51923f30 \
     -H "Content-Type: application/json" \
     -d '{
       "phoneNumber": "918210196406",
       "message": "Hello from fixed WhatsApp service!"
     }'
   ```

### Option 2: Using the Script

1. **Run the reset script:**
   ```bash
   npx ts-node scripts/reset-user-session.ts 9e13b576-da99-48fd-bef9-505b51923f30
   ```

2. **Follow steps 2-6 from Option 1**

### Option 3: Manual Database Cleanup

1. **Connect to your PostgreSQL database**

2. **Run this SQL:**
   ```sql
   UPDATE whatsapp_sessions 
   SET 
     creds = NULL,
     keys = NULL,
     "connectionState" = 'disconnected',
     error = NULL,
     "retryCount" = 0,
     "qrCode" = NULL
   WHERE "userId" = '9e13b576-da99-48fd-bef9-505b51923f30';
   ```

3. **Follow steps 2-6 from Option 1**

## 📝 What Changed

### Before (Broken):
```typescript
// Tried to create dynamic columns
await sessionRepo.update({ userId }, { 
  ["device-list-918210196406"]: serialized  // ❌ Column doesn't exist!
});
```

### After (Fixed):
```typescript
// Stores all keys in the 'keys' column as JSON
const existingKeys = record?.keys ? JSON.parse(record.keys) : {};
existingKeys["device-list-918210196406"] = serialized;
await sessionRepo.update({ userId }, { 
  keys: JSON.stringify(existingKeys)  // ✅ Uses existing column!
});
```

## 🎯 Key Points

1. **Server Restart Required**: The new code won't take effect until you restart the server
2. **Session Reset Required**: Existing corrupted sessions need to be reset
3. **Re-authentication Required**: You'll need to scan the QR code again
4. **Future-Proof**: This fix ensures the auth state system works correctly going forward

## 🔧 New API Endpoints

### Reset Auth State
```bash
POST /api/wa/reset/:userId
```
Cleans up corrupted auth state for a specific user.

**Response:**
```json
{
  "success": true,
  "message": "Auth state reset successfully. Please login again to create a new session."
}
```

## 🛡️ Prevention

The updated code now:
- ✅ Uses proper database schema
- ✅ Stores all keys in JSON format
- ✅ Handles errors gracefully
- ✅ Provides cleanup utilities
- ✅ Logs detailed error messages

## ❓ Troubleshooting

### If you still see the error after following these steps:

1. **Check if server restarted:**
   ```bash
   # Look for this in server logs:
   # "🟢 Starting WhatsApp session for user: ..."
   ```

2. **Verify database was updated:**
   ```sql
   SELECT "userId", "connectionState", creds, keys 
   FROM whatsapp_sessions 
   WHERE "userId" = '9e13b576-da99-48fd-bef9-505b51923f30';
   ```

3. **Check for TypeScript compilation:**
   ```bash
   npx tsc --noEmit
   ```

4. **Clear any caches:**
   ```bash
   rm -rf dist/
   npm run build
   ```

## 📞 Need Help?

If you're still experiencing issues:
1. Check server logs for detailed error messages
2. Verify the database schema matches the model
3. Ensure all dependencies are up to date
4. Try with a completely new user ID to test

---

**Status**: ✅ Fixed and Ready to Use
**Last Updated**: 2025-11-06

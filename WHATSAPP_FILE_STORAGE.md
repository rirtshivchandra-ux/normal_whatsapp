# WhatsApp Async Connection System

This project uses a **hybrid approach** with **asynchronous connection handling**:

- **Users & Tenants** → Database (PostgreSQL with TypeORM)
- **WhatsApp Sessions** → File Storage with async processing
- **Session Status** → Real-time status tracking in JSON files

## 📁 WhatsApp Session Storage

WhatsApp session data is stored in multiple locations:
- `./data/session-status/` - Session status and QR codes
- `./data/auth/` - Baileys authentication state (multi-file)

This includes:
- Real-time session status tracking
- QR codes when generated
- Connection state management
- Session credentials from Baileys
- Encryption keys and authentication data

## 🔧 Why This Approach?

1. **User Management** - Database provides robust user management, relationships, and queries
2. **Immediate API Responses** - All endpoints return within 2 seconds, no more hanging requests
3. **Background Processing** - WhatsApp connections happen asynchronously in the background
4. **Latest Baileys Integration** - Uses current best practices and latest version detection
5. **Real-time Status** - Session status is tracked in real-time with detailed state information
6. **Performance** - Reduces API response times and prevents connection timeouts
7. **Reliability** - Automatic cleanup and proper error handling

## 🚀 API Usage

The API endpoints remain the same. Use your database user ID in the requests:

### Create WhatsApp Session (Returns Immediately)
```bash
curl --location 'http://localhost:3000/api/whatsapp/login' \
--header 'Content-Type: application/json' \
--header 'Authorization: Bearer YOUR_JWT_TOKEN' \
--data '{
  "userId": "your-database-user-id",
  "deviceName": "My Device",
  "platform": "Web"
}'

# Response (immediate):
{
  "success": true,
  "message": "WhatsApp session is being created",
  "data": {
    "userId": "your-user-id",
    "sessionId": "session_id",
    "status": "initializing",
    "instructions": {
      "qr": "Use GET /api/whatsapp/qr/:userId to get QR code when ready",
      "status": "Use GET /api/whatsapp/status/:userId to check connection status"
    }
  }
}
```

### Get QR Code (When Ready)
```bash
curl --location 'http://localhost:3000/api/whatsapp/qr/your-database-user-id' \
--header 'Authorization: Bearer YOUR_JWT_TOKEN'

# Response when QR is ready:
{
  "success": true,
  "message": "QR code retrieved successfully",
  "data": {
    "userId": "your-user-id",
    "qrCode": "qr-code-string",
    "status": "qr_ready",
    "instructions": "Scan this QR code with your WhatsApp mobile app"
  }
}

# Response when QR is not ready yet:
{
  "success": false,
  "message": "QR code not yet available",
  "data": {
    "userId": "your-user-id",
    "status": "connecting",
    "suggestion": "Session is still connecting. Try again in a few seconds."
  }
}
```

### Check Session Status
```bash
curl --location 'http://localhost:3000/api/whatsapp/status/your-database-user-id' \
--header 'Authorization: Bearer YOUR_JWT_TOKEN'

# Response:
{
  "success": true,
  "message": "Session status retrieved",
  "data": {
    "userId": "your-user-id",
    "sessionId": "session-id",
    "status": "connected",
    "createdAt": "2023-11-05T10:30:00.000Z",
    "updatedAt": "2023-11-05T10:35:00.000Z",
    "lastActive": "2023-11-05T10:35:00.000Z",
    "retryCount": 0,
    "deviceInfo": {
      "deviceName": "My Device",
      "platform": "Web"
    },
    "hasQR": true
  }
}
```

### Send Message (After Connected)
```bash
curl --location 'http://localhost:3000/api/whatsapp/send/your-database-user-id' \
--header 'Content-Type: application/json' \
--header 'Authorization: Bearer YOUR_JWT_TOKEN' \
--data '{
  "phoneNumber": "+1234567890",
  "message": "Hello World!"
}'
```

## 📊 Data Flow

1. **Authentication** - JWT tokens validated against database users
2. **Session Creation** - Immediate API response, background connection starts
3. **Status Tracking** - Real-time session status stored in `./data/session-status/`
4. **QR Generation** - QR codes stored when generated, retrievable via API
5. **Connection Management** - Background process handles WhatsApp socket connections
6. **Message Sending** - Uses established connections with status validation

## 🔄 Session Status States

- **`initializing`** - Session is being set up
- **`connecting`** - Connecting to WhatsApp servers  
- **`qr_ready`** - QR code is available for scanning
- **`connected`** - Successfully connected to WhatsApp
- **`failed`** - Connection failed
- **`disconnected`** - Session was disconnected

## 🔒 Security

- User authentication still uses database with bcrypt password hashing
- JWT tokens contain database user IDs
- WhatsApp session files contain encrypted Baileys credentials
- File permissions should be restricted in production

## 🛠 File Structure

```
data/
└── whatsapp_sessions.json    # WhatsApp session storage

src/
├── utils/
│   └── whatsappFileAuth.ts   # WhatsApp file storage manager
├── services/
│   ├── auth.service.ts       # Database-based user auth
│   └── WhatsAppService.ts    # Uses file storage for sessions
└── middleware/
    └── auth.middleware.ts    # Database user validation
```

## 🔄 Session Lifecycle

1. **Login Request** - Validates user in database
2. **Create Session** - Stores session in file with user ID reference
3. **QR Generation** - Baileys credentials stored in file
4. **WhatsApp Connection** - Updates session status in file
5. **Message Operations** - Uses file-stored credentials
6. **Logout** - Deactivates session in file

## 📝 Backup Recommendations

### Database Backup
Use your standard PostgreSQL backup procedures for user data.

### WhatsApp Sessions Backup
```bash
# Simple file backup
cp -r ./data ./backup-$(date +%Y%m%d)

# Or create a tar archive
tar -czf whatsapp-sessions-$(date +%Y%m%d).tar.gz ./data
```

## 🐛 Troubleshooting

### Common Issues

1. **User Not Found** - Ensure the user ID exists in your database
2. **Session File Permissions** - Check that the app can read/write to `./data/`
3. **Missing Sessions** - Verify `whatsapp_sessions.json` exists and is valid JSON

### Debug Mode

Set environment variable for detailed logging:
```bash
DEBUG=whatsapp-sessions npm run dev
```
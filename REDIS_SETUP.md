# Redis Setup Guide for Windows

## Option 1: Install Redis using Windows Subsystem for Linux (WSL) - Recommended

1. **Install WSL2** (if not already installed):
   ```powershell
   wsl --install
   ```

2. **Install Redis in WSL**:
   ```bash
   sudo apt update
   sudo apt install redis-server
   ```

3. **Start Redis**:
   ```bash
   sudo service redis-server start
   ```

4. **Test Redis**:
   ```bash
   redis-cli ping
   # Should return: PONG
   ```

## Option 2: Use Docker (Easiest)

1. **Install Docker Desktop** from https://www.docker.com/products/docker-desktop

2. **Run Redis container**:
   ```bash
   docker run -d --name redis-server -p 6379:6379 redis:latest
   ```

3. **Test connection**:
   ```bash
   docker exec -it redis-server redis-cli ping
   # Should return: PONG
   ```

## Option 3: Use Redis Cloud (Free Tier)

1. Go to https://redis.com/try-free/
2. Create a free account
3. Create a new database
4. Update your `.env` file with the connection details:
   ```env
   REDIS_HOST=your-redis-cloud-host
   REDIS_PORT=your-redis-cloud-port
   REDIS_PASSWORD=your-redis-cloud-password
   ```

## Option 4: Install Redis on Windows (Native)

1. **Download Redis for Windows** from:
   - https://github.com/microsoftarchive/redis/releases
   - Or use Chocolatey: `choco install redis-64`

2. **Start Redis**:
   ```cmd
   redis-server
   ```

## Verify Installation

After setting up Redis, test the connection:

```bash
npm run test:redis
```

Or manually:
```bash
npx ts-node src/utils/redis-test.ts
```

## Troubleshooting

### Connection Refused
- Make sure Redis is running
- Check if the port 6379 is available
- Verify firewall settings

### Authentication Failed
- Check if Redis requires a password
- Update REDIS_PASSWORD in .env file

### Timeout Issues
- Increase connectTimeout in Redis config
- Check network connectivity
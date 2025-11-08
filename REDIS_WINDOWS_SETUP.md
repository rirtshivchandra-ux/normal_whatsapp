# Redis Setup for Windows (Without Docker)

## Option 1: Using Windows Subsystem for Linux (WSL) - Recommended

### Step 1: Install WSL2
```powershell
# Run as Administrator
wsl --install
# Restart your computer after installation
```

### Step 2: Install Redis in WSL
```bash
# Update package list
sudo apt update

# Install Redis
sudo apt install redis-server

# Start Redis service
sudo service redis-server start

# Test Redis
redis-cli ping
# Should return: PONG
```

### Step 3: Configure Redis to start automatically
```bash
# Edit Redis config
sudo nano /etc/redis/redis.conf

# Find and modify these lines:
# supervised no -> supervised systemd
# bind 127.0.0.1 -> bind 0.0.0.0 (to allow connections from Windows)

# Restart Redis
sudo service redis-server restart
```

## Option 2: Native Windows Installation

### Using Chocolatey (Package Manager)
```powershell
# Install Chocolatey first (if not installed)
Set-ExecutionPolicy Bypass -Scope Process -Force; [System.Net.ServicePointManager]::SecurityProtocol = [System.Net.ServicePointManager]::SecurityProtocol -bor 3072; iex ((New-Object System.Net.WebClient).DownloadString('https://community.chocolatey.org/install.ps1'))

# Install Redis
choco install redis-64

# Start Redis
redis-server
```

### Manual Installation
1. Download Redis for Windows from: https://github.com/microsoftarchive/redis/releases
2. Extract to a folder (e.g., C:\Redis)
3. Open Command Prompt as Administrator
4. Navigate to Redis folder: `cd C:\Redis`
5. Start Redis: `redis-server.exe`

## Option 3: Using Memurai (Redis-compatible for Windows)

1. Download from: https://www.memurai.com/
2. Install the MSI package
3. Start Memurai service
4. Use same Redis commands and clients

## Option 4: Cloud Redis (Free Tier)

### Redis Cloud
1. Go to https://redis.com/try-free/
2. Create free account
3. Create database
4. Update .env with connection details

### Upstash Redis
1. Go to https://upstash.com/
2. Create free account
3. Create Redis database
4. Update .env with connection details

## Testing Your Installation

After installing Redis, test it:

```bash
# Test Redis CLI
redis-cli ping

# Should return: PONG

# Test from your application
npm run test:redis
```

## Configuration for Your App

Update your `.env` file based on your installation:

### For WSL/Local Redis:
```env
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0
```

### For Cloud Redis:
```env
REDIS_HOST=your-cloud-redis-host
REDIS_PORT=your-cloud-redis-port
REDIS_PASSWORD=your-cloud-redis-password
REDIS_DB=0
```

## Troubleshooting

### WSL Issues
- Make sure WSL2 is installed: `wsl --version`
- Check WSL status: `wsl --status`
- Start WSL: `wsl`

### Connection Issues
- Check if Redis is running: `redis-cli ping`
- Check port availability: `netstat -an | findstr 6379`
- Check Windows Firewall settings

### Service Issues
```bash
# Check Redis status (WSL)
sudo service redis-server status

# Start Redis (WSL)
sudo service redis-server start

# Stop Redis (WSL)
sudo service redis-server stop
```
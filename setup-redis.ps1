# Redis Setup Script for Windows
# Run this in PowerShell as Administrator

Write-Host "🚀 Setting up Redis for Windows..." -ForegroundColor Green

# Check if WSL is available
$wslAvailable = Get-Command wsl -ErrorAction SilentlyContinue

if ($wslAvailable) {
    Write-Host "✅ WSL detected. Installing Redis in WSL..." -ForegroundColor Green
    
    # Install Redis in WSL
    wsl sudo apt update
    wsl sudo apt install -y redis-server
    
    # Start Redis
    wsl sudo service redis-server start
    
    # Test Redis
    $testResult = wsl redis-cli ping
    if ($testResult -eq "PONG") {
        Write-Host "✅ Redis installed and running successfully!" -ForegroundColor Green
        Write-Host "🔗 Redis is available at localhost:6379" -ForegroundColor Cyan
    } else {
        Write-Host "❌ Redis installation failed" -ForegroundColor Red
    }
} else {
    Write-Host "⚠️ WSL not available. Checking for Chocolatey..." -ForegroundColor Yellow
    
    # Check if Chocolatey is available
    $chocoAvailable = Get-Command choco -ErrorAction SilentlyContinue
    
    if ($chocoAvailable) {
        Write-Host "✅ Chocolatey detected. Installing Redis..." -ForegroundColor Green
        choco install redis-64 -y
        
        Write-Host "🚀 Starting Redis server..." -ForegroundColor Green
        Start-Process "redis-server" -WindowStyle Minimized
        
        Start-Sleep -Seconds 3
        
        # Test Redis
        try {
            $testResult = redis-cli ping
            if ($testResult -eq "PONG") {
                Write-Host "✅ Redis installed and running successfully!" -ForegroundColor Green
            }
        } catch {
            Write-Host "❌ Redis test failed" -ForegroundColor Red
        }
    } else {
        Write-Host "❌ Neither WSL nor Chocolatey available." -ForegroundColor Red
        Write-Host "📋 Please install one of the following:" -ForegroundColor Yellow
        Write-Host "   1. WSL2: wsl --install" -ForegroundColor Cyan
        Write-Host "   2. Chocolatey: https://chocolatey.org/install" -ForegroundColor Cyan
        Write-Host "   3. Manual Redis: https://github.com/microsoftarchive/redis/releases" -ForegroundColor Cyan
    }
}

Write-Host "🧪 Testing your application's Redis connection..." -ForegroundColor Green
npm run test:redis
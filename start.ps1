# PowerShell startup script for DocuMate AI (Simplified)

Write-Host "🚀 Starting DocuMate AI..." -ForegroundColor Green
Write-Host ""

# Check if .env exists
if (-not (Test-Path .env)) {
    Write-Host "⚠️  Warning: .env file not found!" -ForegroundColor Yellow
    Write-Host "   Please copy .env.example to .env and add your API keys"
    Write-Host ""
    $response = Read-Host "Do you want to create .env now? (y/n)"
    if ($response -eq "y" -or $response -eq "Y") {
        Copy-Item .env.example .env
        Write-Host "✅ Created .env file. Please edit it and add your API keys." -ForegroundColor Green
        exit 0
    }
}

# Start Docker services
Write-Host "📦 Starting Docker services..." -ForegroundColor Cyan
docker-compose up --build

Write-Host ""
Write-Host "✅ DocuMate AI is running!" -ForegroundColor Green
Write-Host ""
Write-Host "Access the application at:"
Write-Host "  🌐 Frontend: http://localhost:3000"
Write-Host "  🔧 Backend API: http://localhost:8001"
Write-Host "  📚 API Docs: http://localhost:8001/docs"
Write-Host "  🗃️  PostgreSQL: localhost:5432"
Write-Host ""

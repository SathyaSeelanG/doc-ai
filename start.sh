#!/bin/bash
# Startup script for DocuMate AI (Simplified)

echo "🚀 Starting DocuMate AI..."
echo ""

# Check if .env exists
if [ ! -f .env ]; then
    echo "⚠️  Warning: .env file not found!"
    echo "   Please copy .env.example to .env and add your API keys"
    echo ""
    read -p "Do you want to create .env now? (y/n) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        cp .env.example .env
        echo "✅ Created .env file. Please edit it and add your API keys."
        exit 0
    fi
fi

# Start Docker services
echo "📦 Starting Docker services..."
docker-compose up --build

echo ""
echo "✅ DocuMate AI is running!"
echo ""
echo "Access the application at:"
echo "  🌐 Frontend: http://localhost:3000"
echo "  🔧 Backend API: http://localhost:8001"
echo "  📚 API Docs: http://localhost:8001/docs"
echo "  🗃️  PostgreSQL: localhost:5432"
echo ""

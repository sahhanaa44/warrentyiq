@echo off
cd /d %~dp0\..
start "intelligence" cmd /k "cd intelligence-service && uvicorn main:app --port 8000"
start "api" cmd /k "cd backend && npm run dev"
start "web" cmd /k "cd frontend && npm run dev"

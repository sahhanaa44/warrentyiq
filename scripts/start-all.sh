#!/usr/bin/env bash
# Starts the analytics service and the API for local use (MongoDB must be reachable via backend/.env).
cd "$(dirname "$0")/.." || exit 1
(cd intelligence-service && uvicorn main:app --port 8000) &
(cd backend && npm run dev) &
(cd frontend && npm run dev) &
wait

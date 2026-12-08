# Deploy checklist
1. MongoDB Atlas: create a free cluster, add a DB user, allow network access (0.0.0.0/0 for demos), copy the connection string.
2. Push this repo to GitHub.
3. Render: New > Blueprint, pick the repo (uses render.yaml). Deploy the intelligence service first, copy its URL into INTELLIGENCE_URL of the API. Set MONGODB_URI, CORS_ORIGINS (your Vercel URL), CLOUDINARY_URL.
4. Seeding happens automatically on the first start of the API (AUTO_SEED=true). To rebuild later: run `npm run seed` in `backend/` with MONGODB_URI and INTELLIGENCE_URL pointing at the deployed services.
5. Vercel: edit `vercel.json` (replace YOUR-RENDER-API.onrender.com with your API host), import the repo with the repo root as root directory. No environment variable is needed because Vercel proxies `/api/*`.
6. Smoke test: log in as each demo role, open FP-Growth Lab, submit a claim as customer, approve it as officer, download a report.
Troubleshooting: 502 from /api/analytics means INTELLIGENCE_URL is wrong or the free service is waking up (retry); CORS errors mean CORS_ORIGINS must match the Vercel origin exactly.

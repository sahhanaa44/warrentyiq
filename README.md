# WarrantyIQ

Warranty claim intelligence: customers file claims, five analysis engines understand them, officers get a clear queue, and analysts see which failures happen together, which batches are slipping and which products to investigate first.

**The engines** (Python, `intelligence-service/`)
1. **FP-Growth** — frequent failure combinations and association rules (support, confidence, lift), with an interactive FP-tree and conditional pattern bases. Compared against **Apriori** on the same data.
2. **Duplicate detection** — TF-IDF + cosine similarity with a side-by-side view of why two claims look alike. Advisory only; officers decide.
3. **Reliability and emerging alerts** — a documented reliability index per product and manufacturer, plus alerts when a failure combination, product or manufacturer accelerates versus its recent baseline.
4. **DBSCAN** clustering of claim features and **XGBoost** priority prediction (with confusion matrix and feature importance).

## Who signs in how
| Who | Where | What they see |
|---|---|---|
| Anyone exploring | **Launch live demo** on the home page (no password). Switch Administrator / Officer / Analyst / Customer from the top bar. | The full synthetic workspace: ~2,260 claims, 1,400 customers, 15 products. |
| Customer | Sign in, or one-click demo | Only their own products and claims |
| Officer | Sign in / demo | Their assigned and unassigned claims, with actions and notes |
| Analyst | Sign in / demo | All analytics, reports, claim data (read-only) |
| Administrator | Sign in / demo | Everything, including users, roles, policies, audit trail |

Demo accounts: `customer@`, `officer@`, `admin@`, `analyst@warrantyiq.demo`, password `Demo@12345`. **All data is synthetic**; manufacturers and products are fictional. On the very first start the API loads the sample workspace automatically (`AUTO_SEED=true`).

## Run locally
```bash
cd intelligence-service && python -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt && uvicorn main:app --port 8000
cd backend && cp .env.example .env     # set MONGODB_URI and JWT_SECRET
npm install && npm run dev             # first start seeds the sample data automatically
cd frontend && cp .env.example .env && npm install && npm run dev      # http://localhost:5173
```
`scripts/start-all.sh` / `start-all.bat` start all three. Re-seed manually with `npm run seed` in `backend/` (always rebuilds from scratch, never duplicates).

## Deploy: MongoDB Atlas + Render + Vercel
1. **MongoDB Atlas** — free M0 cluster, a database user, Network Access `0.0.0.0/0`. Copy the connection string and add `/warrantyiq` as the database name.
2. **Render** — push the repo to GitHub, then *New > Blueprint* and pick it (`render.yaml` creates two services). Deploy **warrantyiq-intelligence** first and copy its URL into `INTELLIGENCE_URL` of **warrantyiq-api**; also set `MONGODB_URI`. `JWT_SECRET` is generated. The first start loads the sample data (about a minute).
3. **Vercel** — open `vercel.json` and replace `YOUR-RENDER-API.onrender.com` with your API host. Import the repo in Vercel (root directory = repo root; it builds `frontend`). Vercel forwards `/api/*` to Render, so there is no CORS setup.
Render's free tier sleeps when idle; the app shows a "waking the server" notice. Ping `/health` every 10 minutes (UptimeRobot) to keep it warm. Details and troubleshooting: `documentation/DEPLOY.md`.

## Environment variables
See `backend/.env.example` and `frontend/.env.example`: `MONGODB_URI`, `JWT_SECRET`, `INTELLIGENCE_URL`, `AUTO_SEED`, optional `CLOUDINARY_URL`, `CORS_ORIGINS`.

## Tests
`cd intelligence-service && pytest -q` (7 algorithm/dataset tests); `cd backend && JWT_SECRET=test npm test` (3 role-permission tests). The end-to-end results of the last full run are in `documentation/TEST_REPORT.md`. Algorithms: `documentation/ALGORITHMS.md`; structure: `documentation/ARCHITECTURE.md`.

## Honest limitations
- Priority labels for XGBoost and the reliability weights are synthetic/heuristic: they demonstrate the method, not real-world accuracy.
- The analytics service mines its own copy of the deterministic dataset; claims added after seeding appear in claims, dashboard, customer and report views but are not mined until re-seeded.
- The claim form has no photo-upload control yet (the Cloudinary endpoint exists, untested with real credentials). Product add/remove exists in the API only.
- Not tested: MongoDB Atlas, Cloudinary, live Vercel/Render deployment.

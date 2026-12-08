# Architecture
```
Browser (React/Vite) ──/api──▶ Express API (Node, TypeScript) ──▶ MongoDB
                                     │
                                     └──▶ FastAPI intelligence service (Python)
```
- **frontend/** — landing page with a browser-side engines lab; role-based app shell; pages in `src/pages`, shared UI in `src/ui.tsx`, API client in `src/api.ts`, design layer in `src/styles.css`. In production Vercel rewrites `/api/*` to the Render API (`vercel.json`), so no CORS configuration is needed; in development Vite proxies `/api` to port 4000.
- **backend/** — `routes/auth` (register/login, bcrypt + JWT), `routes/claims` (workflow, notes, audit), `routes/insight` (dashboard aggregations, customers, products, notification feed), `routes/admin` (policies, categories, roles, reviews, integrations), `routes/misc` (analytics proxy, catalogue helpers), `routes/files` (Cloudinary upload, reports as PDF/Excel/CSV). Role checks run server-side in `middleware/auth.ts`. `seed.ts` rebuilds the sample workspace and runs automatically on the first start when the database is empty.
- **intelligence-service/** — `fpgrowth.py` (FP-Growth, Apriori, rules), `ml.py` (TF-IDF, DBSCAN, XGBoost), `gen_data.py` (synthetic relational dataset), `main.py` (REST endpoints, reliability, alerts, trends).
- **Data flow for figures:** dashboard, claims, customers, products and reports read MongoDB; mining, similarity, reliability and alerts read the analytics service's copy of the same deterministic dataset. Claims added after seeding appear in MongoDB-backed views but are not mined until re-seeded.

## Collections
users, products, batches, registrations, claims (status history embedded), notifications, audit, experiments, policies, categories, reviews. Indexes on role, claim code/status/family/manufacturer/date, customer, serial.

## Roles
customer (own claims only) · officer (assigned or unassigned claims, can action them) · analyst (analytics, reports, read-only claims data) · admin (everything, including users, roles, policies and audit).

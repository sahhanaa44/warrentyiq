# Test report (executed, not assumed)
Environment: Ubuntu sandbox, real `mongod` on localhost, Python 3.12, Node 22, headless Chromium (1440x900 and 390x800). **Not run:** MongoDB Atlas, Cloudinary (no credentials), Vercel/Render deployment.

## Unit tests
- Python (7 pass): FP-Growth known example; FP-Growth == Apriori on 600 claims at two thresholds; rule support/confidence/lift hand-calculated; planted pattern discovered; TF-IDF finds a planted duplicate; DBSCAN + XGBoost run; dataset is relational (>= 2,000 claims, > 300 customers, every claim has a registered unit).
- Backend role permissions (3 pass): admin allowed, customer 403, missing token 401.

## Zero-setup start (fresh empty database)
With the analytics service running, starting the API on an empty database loaded the sample workspace automatically in about 20 seconds: 15 products, 1,400 customers, 2,015 registered units, 2,262 claims. Running `npm run seed` twice produced identical totals (repeatable, no duplicates).

## API checks (real MongoDB)
Dashboard KPIs and charts; customer search/profile; product list/detail with batch breakdown; claim search, filters, sort, pagination; customers see only their own claims; claim detail with history; staff notification feed; 10 report downloads (CSV and PDF for 5 report types; valid PDF header); login, role blocking, claim submission and status changes; analytics proxy for GET and POST.

## Browser checks: 69 of 69 passed (fresh database, Vite preview proxying /api)
- Landing page: hero and lab render; FP-Growth lab mines in the browser; duplicate lab shows a score; reliability lab shows a risk label; **Launch live demo** opens the admin workspace without a password; the top-bar **Demo as** switch changes the role to Customer.
- For each role (customer, officer, analyst, admin): sign-in via the demo card; every page in the sidebar renders with data, no error text ("undefined", "NaN", "Request failed"), and no console or page errors (fonts are bundled, so there are no external font requests).
- Interactions: claims search and status filter; claim drawer with timeline; FP-tree and conditional pattern base; network graph tab; duplicate check with side-by-side comparison; customer files a claim through the modal; no horizontal overflow at 390 px on Overview, FP-Growth Lab and Claims.
Bugs found and fixed during testing: the duplicate check failed because the proxy only forwarded GET; a customer page called an analyst-only endpoint; a 10 px overflow on mobile caused by the demo role switch.

## Not verified
Atlas connectivity, Cloudinary upload, live Vercel/Render deployments, other browsers and real devices, dark mode (not implemented).

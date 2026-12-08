import { Router } from "express"; import { Product, Batch, Audit, Notification, Experiment, User, Registration, Claim } from "../models";
import { authenticate, allow, AuthReq } from "../middleware/auth";
export const intel = Router(); intel.use(authenticate, allow("analyst", "admin", "officer"));
const base = () => process.env.INTELLIGENCE_URL || "http://127.0.0.1:8000";
intel.get("/*", async (req: AuthReq, res) => {
  try { const q = req.url; const r = await fetch(base() + q); const d: any = await r.json();
    if (q.startsWith("/fp-growth/mine") && req.user!.role !== "officer") await Experiment.create({ user: req.user!.id, params: req.query, nTransactions: d.n, nItemsets: d.n_itemsets, nRules: d.rules?.length, seconds: d.seconds });
    res.status(r.status).json(d);
  } catch { res.status(502).json({ ok: false, error: "Intelligence service unreachable" }); } });
intel.post("/*", async (req: AuthReq, res) => {
  try { const r = await fetch(base() + req.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req.body || {}) }); res.status(r.status).json(await r.json()); }
  catch { res.status(502).json({ ok: false, error: "Intelligence service unreachable" }); } });
export const catalog = Router(); catalog.use(authenticate);
catalog.get("/products", async (_q, res) => res.json({ ok: true, items: await Product.find() }));
catalog.get("/batches", allow("admin", "analyst", "officer"), async (_q, res) => res.json({ ok: true, items: await Batch.find().populate("product") }));
catalog.get("/notifications", async (q: AuthReq, res) => res.json({ ok: true, items: await Notification.find({ user: q.user!.id }).sort({ createdAt: -1 }).limit(50) }));
catalog.get("/audit", allow("admin"), async (_q, res) => res.json({ ok: true, items: await Audit.find().sort({ createdAt: -1 }).limit(200) }));
catalog.get("/users", allow("admin"), async (_q, res) => res.json({ ok: true, items: await User.find().select("-passwordHash") }));
catalog.get("/experiments", allow("admin", "analyst"), async (_q, res) => res.json({ ok: true, items: await Experiment.find().sort({ createdAt: -1 }).limit(100) }));
catalog.get("/registrations", async (q: AuthReq, res) => res.json({ ok: true, items: await Registration.find({ customer: q.user!.id }).populate("product") }));
catalog.get("/overview", allow("admin", "analyst", "officer"), async (_q, res) => {
  const by = await Claim.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]);
  const monthly = await Claim.aggregate([{ $group: { _id: { $dateToString: { format: "%Y-%m", date: "$filedOn" } }, n: { $sum: 1 } } }, { $sort: { _id: 1 } }]);
  res.json({ ok: true, total: await Claim.countDocuments(), byStatus: by, monthly }); });

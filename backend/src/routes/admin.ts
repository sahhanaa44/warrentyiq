import { Router } from "express"; import mongoose from "mongoose"; import { z } from "zod";
import { Product, Claim, Policy, Category, Review, User, Notification, Audit, ROLES } from "../models"; import { authenticate, allow, AuthReq } from "../middleware/auth";
const r = Router(); r.use(authenticate);
const log = (q: AuthReq, action: string, entity: string, id: string, d?: any) => Audit.create({ user: q.user!.id, role: q.user!.role, action, entity, entityId: id, details: d });
const crud = (path: string, M: any, schema: z.ZodTypeAny, entity: string) => {
  r.get(path, allow("admin", "analyst", "officer"), async (_q, res) => res.json({ ok: true, items: await M.find().sort({ createdAt: -1 }) }));
  r.post(path, allow("admin"), async (q: AuthReq, res) => { const b = schema.safeParse(q.body); if (!b.success) return res.status(400).json({ ok: false, error: b.error.flatten() }); const d = await M.create(b.data); await log(q, entity + ".create", entity, d.id); res.status(201).json({ ok: true, item: d }); });
  r.delete(path + "/:id", allow("admin"), async (q: AuthReq, res) => { await M.findByIdAndDelete(q.params.id); await log(q, entity + ".delete", entity, q.params.id); res.json({ ok: true }); });
};
crud("/policies", Policy, z.object({ name: z.string().min(2), months: z.number().int().min(1).max(120), coverage: z.string().optional() }), "policy");
crud("/categories", Category, z.object({ name: z.string().min(2), component: z.string().optional(), severity: z.enum(["low", "medium", "critical"]) }), "category");
r.patch("/users/:id/role", allow("admin"), async (q: AuthReq, res) => { const role = z.enum(ROLES).safeParse(q.body.role); if (!role.success) return res.status(400).json({ ok: false, error: "Invalid role" });
  if (q.params.id === q.user!.id) return res.status(400).json({ ok: false, error: "You cannot change your own role" });
  const u = await User.findByIdAndUpdate(q.params.id, { role: role.data }, { new: true }).select("-passwordHash"); await log(q, "user.role", "user", q.params.id, { role: role.data }); res.json({ ok: true, user: u }); });
r.post("/notifications/read", async (q: AuthReq, res) => { await Notification.updateMany({ user: q.user!.id }, { read: true }); res.json({ ok: true }); });
r.post("/reviews", allow("officer", "admin"), async (q: AuthReq, res) => { const b = z.object({ claim: z.string(), matchedClaim: z.string(), similarity: z.number(), decision: z.enum(["duplicate", "unrelated"]) }).safeParse(q.body);
  if (!b.success) return res.status(400).json({ ok: false, error: b.error.flatten() }); const d = await Review.create({ ...b.data, officer: q.user!.id }); await log(q, "similarity.review", "claim", b.data.claim, b.data); res.status(201).json({ ok: true, item: d }); });
r.get("/reviews", allow("officer", "admin", "analyst"), async (_q, res) => res.json({ ok: true, items: await Review.find().sort({ createdAt: -1 }).limit(100) }));
r.post("/products", allow("admin"), async (q: AuthReq, res) => { const b = z.object({ name: z.string().min(2), family: z.string().optional(), model: z.string().optional(), warrantyMonths: z.number().int().min(1).max(120).default(24) }).safeParse(q.body);
  if (!b.success) return res.status(400).json({ ok: false, error: b.error.flatten() }); const d = await Product.create(b.data); await log(q, "product.create", "product", d.id); res.status(201).json({ ok: true, item: d }); });
r.delete("/products/:id", allow("admin"), async (q: AuthReq, res) => { await Product.findByIdAndDelete(q.params.id); await log(q, "product.delete", "product", q.params.id); res.json({ ok: true }); });
r.get("/customers", allow("admin", "officer"), async (_q, res) => { const cs = await User.find({ role: "customer" }).select("-passwordHash").lean(); const n = await Claim.aggregate([{ $group: { _id: "$customer", n: { $sum: 1 } } }]); const m = new Map(n.map((x: any) => [String(x._id), x.n]));
  res.json({ ok: true, items: cs.map(c => ({ ...c, claims: m.get(String(c._id)) || 0 })) }); });
r.get("/integrations", allow("admin"), async (_q, res) => { let intel = "unreachable"; try { const x = await fetch((process.env.INTELLIGENCE_URL || "http://127.0.0.1:8000") + "/health"); intel = x.ok ? "connected" : "error"; } catch {}
  res.json({ ok: true, items: [{ name: "MongoDB", status: mongoose.connection.readyState === 1 ? "connected" : "disconnected" }, { name: "Intelligence service", status: intel }, { name: "Cloudinary", status: process.env.CLOUDINARY_URL ? "configured" : "not configured" }, { name: "JWT secret", status: process.env.JWT_SECRET ? "configured" : "missing" }] }); });
export default r;

import { Router } from "express"; import { z } from "zod";
import { Claim, Registration, Audit, Notification, User } from "../models"; import { authenticate, allow, AuthReq } from "../middleware/auth";
const r = Router(); r.use(authenticate);
const audit = (req: AuthReq, action: string, id: string, details?: any) => Audit.create({ user: req.user!.id, role: req.user!.role, action, entity: "claim", entityId: id, details });
r.post("/", allow("customer"), async (req: AuthReq, res) => {
  const b = z.object({ registration: z.string(), description: z.string().min(10), symptoms: z.array(z.string()).min(1) }).safeParse(req.body);
  if (!b.success) return res.status(400).json({ ok: false, error: b.error.flatten() });
  const reg: any = await Registration.findOne({ _id: b.data.registration, customer: req.user!.id }).populate("product");
  if (!reg) return res.status(404).json({ ok: false, error: "Registration not found" });
  const expires = new Date(reg.purchasedOn); expires.setMonth(expires.getMonth() + (reg.product?.warrantyMonths ?? 24));
  if (expires < new Date()) return res.status(422).json({ ok: false, error: `Warranty expired on ${expires.toISOString().slice(0, 10)}` });
  const u: any = await User.findById(req.user!.id), n = await Claim.countDocuments();
  const c = await Claim.create({ ...b.data, code: `C${String(n + 1).padStart(5, "0")}`, serial: reg.serial, customer: u.id, product: reg.product._id, batch: reg.batch, family: reg.product.family, manufacturer: reg.product.manufacturer, model: reg.product.name, region: u.region, city: u.city, history: [{ status: "submitted", by: u.id }] });
  await audit(req, "claim.submit", c.id); res.status(201).json({ ok: true, claim: c });
});
const SORT: Record<string, string> = { filedOn: "filedOn", code: "code", status: "status", priority: "priority", cost: "cost", model: "model" };
r.get("/", async (req: AuthReq, res) => {
  const q = req.query as Record<string, string>, page = Math.max(1, +(q.page || 1)), limit = Math.min(+(q.limit || 15), 100); const f: any = {};
  if (req.user!.role === "customer") f.customer = req.user!.id; else if (req.user!.role === "officer") f.$or = [{ assignedTo: req.user!.id }, { assignedTo: null }];
  for (const k of ["status", "priority", "family", "manufacturer", "model", "region"]) if (q[k]) f[k] = q[k];
  if (q.from || q.to) f.filedOn = { ...(q.from && { $gte: new Date(q.from) }), ...(q.to && { $lte: new Date(q.to + "T23:59:59Z") }) };
  if (q.search) { const rx = new RegExp(q.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"); const us = req.user!.role === "customer" ? [] : await User.find({ $or: [{ name: rx }, { email: rx }, { customerId: rx }] }).select("_id").limit(200);
    f.$and = [...(f.$and || []), { $or: [{ code: rx }, { description: rx }, { model: rx }, { symptoms: rx }, { serial: rx }, { customer: { $in: us.map(u => u._id) } }] }]; }
  const sort: any = { [SORT[q.sort] || "filedOn"]: q.dir === "asc" ? 1 : -1, _id: -1 };
  const [items, total] = await Promise.all([Claim.find(f).sort(sort).skip((page - 1) * limit).limit(limit).populate("customer", "name email customerId").lean(), Claim.countDocuments(f)]);
  res.json({ ok: true, items, total, page, pages: Math.ceil(total / limit) });
});
r.get("/:id", async (req: AuthReq, res) => {
  const c: any = await Claim.findOne({ $or: [{ code: req.params.id }, ...(/^[0-9a-f]{24}$/i.test(req.params.id) ? [{ _id: req.params.id }] : [])] }).populate("customer", "name email customerId city region").populate("product", "name code manufacturer family warrantyMonths price").populate("assignedTo", "name").populate("history.by", "name role").populate("registration", "serial purchasedOn").lean();
  if (!c || (req.user!.role === "customer" && String(c.customer._id) !== req.user!.id)) return res.status(404).json({ ok: false, error: "Claim not found" });
  const previous = await Claim.find({ registration: c.registration?._id, _id: { $ne: c._id } }).select("code symptoms status filedOn").sort({ filedOn: -1 }).limit(5).lean();
  if (req.user!.role === "customer") c.history = c.history.map((h: any) => ({ ...h, note: h.status === "note" ? undefined : h.note }));
  res.json({ ok: true, claim: c, previous });
});
r.post("/:id/notes", allow("officer", "admin"), async (req: AuthReq, res) => {
  const note = z.string().min(2).max(1000).safeParse(req.body.note); if (!note.success) return res.status(400).json({ ok: false, error: "Note required" });
  const c = await Claim.findById(req.params.id); if (!c) return res.status(404).json({ ok: false, error: "Not found" });
  c.history.push({ status: "note", by: req.user!.id as any, note: note.data, at: new Date() } as any); await c.save(); await audit(req, "claim.note", c.id); res.json({ ok: true });
});
r.patch("/:id/status", allow("officer", "admin"), async (req: AuthReq, res) => {
  const b = z.object({ status: z.enum(["under_review", "info_requested", "approved", "rejected", "resolved"]), note: z.string().optional(), cost: z.number().min(0).optional() }).safeParse(req.body);
  if (!b.success) return res.status(400).json({ ok: false, error: b.error.flatten() });
  const c = await Claim.findById(req.params.id); if (!c) return res.status(404).json({ ok: false, error: "Not found" });
  c.status = b.data.status; c.history.push({ status: b.data.status, by: req.user!.id as any, note: b.data.note, at: new Date() } as any);
  if (b.data.cost !== undefined) c.cost = b.data.cost; if (!c.assignedTo) c.assignedTo = req.user!.id as any;
  if (b.data.status === "resolved") { c.resolvedOn = new Date(); c.resolutionDays = Math.max(1, Math.round((+c.resolvedOn - +c.filedOn) / 864e5)); } await c.save();
  await Notification.create({ user: c.customer, text: `Claim ${c.code} is now ${b.data.status.replace("_", " ")}` }); await audit(req, "claim.status", c.id, b.data); res.json({ ok: true, claim: c });
});
r.patch("/:id/assign", allow("admin"), async (req: AuthReq, res) => {
  const o = await User.findOne({ _id: req.body.officer, role: "officer" }); if (!o) return res.status(400).json({ ok: false, error: "Not an officer" });
  const c = await Claim.findByIdAndUpdate(req.params.id, { assignedTo: o.id }, { new: true }); await audit(req, "claim.assign", req.params.id, { officer: o.id }); res.json({ ok: true, claim: c });
});
export default r;

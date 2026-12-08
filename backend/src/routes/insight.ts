import { Router } from "express"; import { Claim, User, Product, Registration } from "../models"; import { authenticate, allow, AuthReq } from "../middleware/auth";
const r = Router(); r.use(authenticate);
const PY = () => process.env.INTELLIGENCE_URL || "http://127.0.0.1:8000";
export const py = async (path: string) => { try { const x = await fetch(PY() + path); return x.ok ? await x.json() : null; } catch { return null; } };
const STAFF = allow("admin", "analyst", "officer"), D = 864e5;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const pct = (cur: number, prev: number) => (prev ? Math.round(((cur - prev) / prev) * 1000) / 10 : null);
const kpi = (value: number, cur: number, prev: number) => ({ value, cur, prev, delta: pct(cur, prev) });

r.get("/dashboard", STAFF, async (req: AuthReq, res) => {
  const q = req.query as Record<string, string>, fam: any = q.family ? { family: q.family } : {}, base: any = { ...fam };
  if (q.from || q.to) base.filedOn = { ...(q.from && { $gte: new Date(q.from) }), ...(q.to && { $lte: new Date(q.to + "T23:59:59Z") }) };
  const last: any = (await Claim.findOne(base).sort({ filedOn: -1 }).select("filedOn").lean())?.filedOn || new Date();
  const e = new Date(+last), a = new Date(+last - 30 * D), b = new Date(+last - 60 * D);
  const win = (extra: any = {}) => Promise.all([Claim.countDocuments({ ...fam, ...extra, filedOn: { $gt: a, $lte: e } }), Claim.countDocuments({ ...fam, ...extra, filedOn: { $gt: b, $lte: a } })]);
  const sum = async (field: string, extra: any, lo: Date, hi: Date, op = "$sum") => (await Claim.aggregate([{ $match: { ...fam, ...extra, filedOn: { $gt: lo, $lte: hi } } }, { $group: { _id: null, v: { [op]: "$" + field } as any } }]))[0]?.v || 0;
  const cnt = (extra: any) => Claim.countDocuments({ ...base, ...extra });
  const [total, appr, rej, pend, resv] = await Promise.all([cnt({}), cnt({ status: "approved" }), cnt({ status: "rejected" }), cnt({ status: { $in: ["submitted", "under_review", "info_requested"] } }), cnt({ status: "resolved" })]);
  const [wT, wA, wR, wP, wV] = await Promise.all([win(), win({ status: "approved" }), win({ status: "rejected" }), win({ status: { $in: ["submitted", "under_review", "info_requested"] } }), win({ status: "resolved" })]);
  const avgNow = await sum("resolutionDays", { status: "resolved" }, a, e, "$avg"), avgPrev = await sum("resolutionDays", { status: "resolved" }, b, a, "$avg");
  const avgAll = (await Claim.aggregate([{ $match: { ...base, status: "resolved" } }, { $group: { _id: null, v: { $avg: "$resolutionDays" } } }]))[0]?.v || 0;
  const spendNow = await sum("cost", {}, a, e), spendPrev = await sum("cost", {}, b, a), spendAll = (await Claim.aggregate([{ $match: base }, { $group: { _id: null, v: { $sum: "$cost" } } }]))[0]?.v || 0;
  const rate = (x: number, y: number, z: number) => (x + y + z ? Math.round((100 * (x + y)) / (x + y + z) * 10) / 10 : 0);
  const [aN, rN, vN, aP, rP, vP] = await Promise.all([Claim.countDocuments({ ...fam, status: "approved", filedOn: { $gt: a, $lte: e } }), Claim.countDocuments({ ...fam, status: "rejected", filedOn: { $gt: a, $lte: e } }), Claim.countDocuments({ ...fam, status: "resolved", filedOn: { $gt: a, $lte: e } }),
    Claim.countDocuments({ ...fam, status: "approved", filedOn: { $gt: b, $lte: a } }), Claim.countDocuments({ ...fam, status: "rejected", filedOn: { $gt: b, $lte: a } }), Claim.countDocuments({ ...fam, status: "resolved", filedOn: { $gt: b, $lte: a } })]);
  const grp = (id: any, extra: any = {}) => Claim.aggregate([{ $match: base }, { $group: { _id: id, n: { $sum: 1 }, cost: { $sum: "$cost" }, ...extra } }, { $sort: { n: -1 } }]);
  const unitsBy = async (field: string) => Object.fromEntries((await Registration.aggregate([{ $lookup: { from: "products", localField: "product", foreignField: "_id", as: "p" } }, { $unwind: "$p" }, { $group: { _id: "$p." + field, u: { $sum: 1 } } }])).map((x: any) => [x._id, x.u]));
  const [monthly, status, byFam, byMan, byReg, symptoms, uF, uM, recent] = await Promise.all([
    Claim.aggregate([{ $match: base }, { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$filedOn" } }, n: { $sum: 1 }, cost: { $sum: "$cost" }, approved: { $sum: { $cond: [{ $in: ["$status", ["approved", "resolved"]] }, 1, 0] } }, rejected: { $sum: { $cond: [{ $eq: ["$status", "rejected"] }, 1, 0] } } } }, { $sort: { _id: 1 } }]),
    grp("$status"), grp("$family"), grp("$manufacturer"), grp("$region"),
    Claim.aggregate([{ $match: base }, { $unwind: "$symptoms" }, { $group: { _id: "$symptoms", n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 10 }]), unitsBy("family"), unitsBy("manufacturer"),
    Claim.find(base).sort({ filedOn: -1 }).limit(10).populate("customer", "name customerId").lean()]);
  const catRates = byFam.map((x: any) => ({ family: x._id, claims: x.n, units: uF[x._id] || 0, per_unit: +(x.n / (uF[x._id] || 1)).toFixed(3) })), avgRate = total / (Object.values(uF).reduce((s: number, v: any) => s + v, 0) as number || 1);
  res.json({ ok: true, asOf: e, window: "last 30 days vs previous 30 days (relative to the latest claim in the selection)",
    kpis: { total: kpi(total, ...wT), received: kpi(wT[0], ...wT), approved: kpi(appr, ...wA), rejected: kpi(rej, ...wR), pending: kpi(pend, ...wP), resolved: kpi(resv, ...wV), avgResolution: kpi(+avgAll.toFixed(1), +avgNow.toFixed(1), +avgPrev.toFixed(1)),
      approvalRate: kpi(rate(appr, resv, rej), rate(aN, vN, rN), rate(aP, vP, rP)), spend: kpi(spendAll, spendNow, spendPrev), highRisk: { value: catRates.filter((c: any) => c.per_unit > avgRate).length, of: catRates.length } },
    monthly, status: status.map((x: any) => ({ name: x._id, n: x.n })), byFamily: byFam.map((x: any) => ({ name: x._id, n: x.n, cost: x.cost, units: uF[x._id] || 0, per_unit: +(x.n / (uF[x._id] || 1)).toFixed(2) })),
    byManufacturer: byMan.map((x: any) => ({ name: x._id, n: x.n, cost: x.cost, units: uM[x._id] || 0, per_unit: +(x.n / (uM[x._id] || 1)).toFixed(2) })), byRegion: byReg.map((x: any) => ({ name: x._id, n: x.n })),
    symptoms: symptoms.map((x: any) => ({ name: x._id, n: x.n })), catRates, recent });
});

r.get("/customers", allow("admin", "officer", "analyst"), async (req, res) => {
  const q = req.query as Record<string, string>, page = Math.max(1, +(q.page || 1)), limit = 20, f: any = { role: "customer" };
  if (q.search) { const rx = new RegExp(esc(q.search), "i"); f.$or = [{ name: rx }, { email: rx }, { customerId: rx }, { city: rx }]; } if (q.region) f.region = q.region;
  const [us, total] = await Promise.all([User.find(f).sort({ customerId: 1 }).skip((page - 1) * limit).limit(limit).select("-passwordHash").lean(), User.countDocuments(f)]); const ids = us.map(u => u._id);
  const [cl, rg] = await Promise.all([Claim.aggregate([{ $match: { customer: { $in: ids } } }, { $group: { _id: "$customer", n: { $sum: 1 }, cost: { $sum: "$cost" }, last: { $max: "$filedOn" }, open: { $sum: { $cond: [{ $in: ["$status", ["submitted", "under_review", "info_requested"]] }, 1, 0] } } } }]), Registration.aggregate([{ $match: { customer: { $in: ids } } }, { $group: { _id: "$customer", n: { $sum: 1 } } }])]);
  const cm = new Map(cl.map((x: any) => [String(x._id), x])), rm = new Map(rg.map((x: any) => [String(x._id), x.n]));
  res.json({ ok: true, total, page, pages: Math.ceil(total / limit), items: us.map((u: any) => ({ ...u, claims: cm.get(String(u._id))?.n || 0, openClaims: cm.get(String(u._id))?.open || 0, cost: cm.get(String(u._id))?.cost || 0, lastClaim: cm.get(String(u._id))?.last, products: rm.get(String(u._id)) || 0 })) });
});
r.get("/customers/:id", allow("admin", "officer", "analyst"), async (req, res) => {
  const u: any = await User.findOne({ $or: [{ customerId: req.params.id }, ...(/^[0-9a-f]{24}$/i.test(req.params.id) ? [{ _id: req.params.id }] : [])], role: "customer" }).select("-passwordHash").lean(); if (!u) return res.status(404).json({ ok: false, error: "Customer not found" });
  const [regs, claims] = await Promise.all([Registration.find({ customer: u._id }).populate("product", "name manufacturer family warrantyMonths price code").lean(), Claim.find({ customer: u._id }).sort({ filedOn: -1 }).select("code model symptoms status priority cost filedOn serial").lean()]);
  const out = regs.map((g: any) => { const exp = new Date(g.purchasedOn); exp.setMonth(exp.getMonth() + (g.product?.warrantyMonths || 24)); return { ...g, warrantyEnds: exp, active: exp > new Date(), claims: claims.filter((c: any) => c.serial === g.serial).length }; });
  res.json({ ok: true, customer: u, registrations: out, claims, totals: { claims: claims.length, cost: claims.reduce((s: number, c: any) => s + (c.cost || 0), 0), open: claims.filter((c: any) => ["submitted", "under_review", "info_requested"].includes(c.status)).length } });
});

const stats = async (match: any = {}) => {
  const [regs, cl] = await Promise.all([Registration.aggregate([{ $group: { _id: "$product", u: { $sum: 1 } } }]), Claim.aggregate([{ $match: match }, { $group: { _id: "$product", n: { $sum: 1 }, cost: { $sum: "$cost" } } }])]);
  return { u: new Map(regs.map((x: any) => [String(x._id), x.u])), c: new Map(cl.map((x: any) => [String(x._id), x])) };
};
r.get("/products", async (_req, res) => {
  const [ps, s, rel] = await Promise.all([Product.find().sort({ family: 1, name: 1 }).lean(), stats(), py("/reliability/products")]); const rm = new Map((rel?.products || []).map((x: any) => [x.code, x]));
  res.json({ ok: true, items: ps.map((p: any) => { const n = s.c.get(String(p._id))?.n || 0, u = s.u.get(String(p._id)) || 0, x: any = rm.get(p.code); return { ...p, units: u, claims: n, cost: s.c.get(String(p._id))?.cost || 0, failureRate: u ? +(n / u).toFixed(3) : 0, score: x?.score ?? null, risk: x?.risk ?? null, trend: x?.trend_pct ?? null }; }) });
});
r.get("/products/:id", async (req, res) => {
  const p: any = await Product.findOne({ $or: [{ code: req.params.id }, ...(/^[0-9a-f]{24}$/i.test(req.params.id) ? [{ _id: req.params.id }] : [])] }).lean(); if (!p) return res.status(404).json({ ok: false, error: "Product not found" });
  const m = { product: p._id }, s = await stats(m), rel = await py("/reliability/products"), x: any = (rel?.products || []).find((y: any) => y.code === p.code);
  const [symptoms, monthly, batches, recent] = await Promise.all([Claim.aggregate([{ $match: m }, { $unwind: "$symptoms" }, { $group: { _id: "$symptoms", n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 8 }]),
    Claim.aggregate([{ $match: m }, { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$filedOn" } }, n: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Claim.aggregate([{ $match: m }, { $lookup: { from: "batches", localField: "batch", foreignField: "_id", as: "b" } }, { $unwind: "$b" }, { $group: { _id: "$b.code", n: { $sum: 1 }, units: { $first: "$b.units" } } }, { $sort: { _id: 1 } }]),
    Claim.find(m).sort({ filedOn: -1 }).limit(10).select("code symptoms status priority cost filedOn").lean()]);
  const n = s.c.get(String(p._id))?.n || 0, u = s.u.get(String(p._id)) || 0;
  res.json({ ok: true, product: { ...p, units: u, claims: n, cost: s.c.get(String(p._id))?.cost || 0, failureRate: u ? +(n / u).toFixed(3) : 0, score: x?.score ?? null, risk: x?.risk ?? null, trend: x?.trend_pct ?? null, repeatRate: x?.repeat_rate ?? null, avgResolution: x?.avg_resolution_days ?? null },
    symptoms: symptoms.map((y: any) => ({ name: y._id, n: y.n })), monthly, batches: batches.map((y: any) => ({ batch: y._id, claims: y.n, units: y.units, rate: +(y.n / y.units).toFixed(2) })), recent });
});

r.get("/feed", STAFF, async (_req, res) => {
  const [high, em, pending] = await Promise.all([Claim.find({ priority: "high", status: { $in: ["submitted", "under_review"] } }).sort({ filedOn: -1 }).limit(8).select("code model symptoms filedOn status").lean(), py("/patterns/emerging"), Claim.countDocuments({ status: "submitted" })]); const items: any[] = [];
  high.forEach((c: any) => items.push({ id: "h" + c.code, type: "claim", severity: "high", title: `High-priority claim ${c.code}`, text: `${c.model}: ${c.symptoms.join(", ")} — ${c.status.replace("_", " ")}.`, at: c.filedOn, link: `/claims?open=${c.code}`, action: "Open claim" }));
  (em?.alerts || []).forEach((a: any, i: number) => items.push({ id: "p" + i, type: "pattern", severity: a.severity, title: `Emerging pattern: ${a.pattern.join(" + ")}`, text: `Frequency ${(a.previous * 100).toFixed(1)}% → ${(a.current * 100).toFixed(1)}% across ${a.models.join(", ")} (batches ${a.batches.join(", ")}).`, at: em.window_end, link: "/fp", action: "Investigate in FP-Growth Lab" }));
  (em?.signals || []).forEach((s: any, i: number) => items.push({ id: "s" + i, type: "signal", severity: s.severity, title: `Rising claims: ${s.name}`, text: s.text, at: em.window_end, link: s.kind === "product" ? "/products" : "/reliability", action: "Review" }));
  if (pending) items.push({ id: "q", type: "queue", severity: "medium", title: `${pending} claims awaiting first review`, text: "Newly submitted claims have not been picked up yet.", at: new Date(), link: "/claims?status=submitted", action: "Open queue" });
  const rank: any = { high: 0, medium: 1, low: 2 }; res.json({ ok: true, items: items.sort((a, b) => rank[a.severity] - rank[b.severity]), analyticsOnline: !!em });
});
export default r;

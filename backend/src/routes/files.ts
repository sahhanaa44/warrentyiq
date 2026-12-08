import { Router } from "express"; import multer from "multer"; import { v2 as cloudinary } from "cloudinary";
import PDFDocument from "pdfkit"; import ExcelJS from "exceljs";
import { authenticate, allow } from "../middleware/auth"; import { Claim } from "../models";
export const uploads = Router(); uploads.use(authenticate);
const mem = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
uploads.post("/claims/:id/attachments", allow("customer", "officer"), mem.single("file"), async (req, res) => {
  if (!process.env.CLOUDINARY_URL) return res.status(503).json({ ok: false, error: "CLOUDINARY_URL not configured" });
  if (!req.file) return res.status(400).json({ ok: false, error: "No file" });
  const url: string = await new Promise((ok, no) => cloudinary.uploader.upload_stream({ folder: "warrantyiq" }, (e, r) => (e || !r ? no(e) : ok(r.secure_url))).end(req.file!.buffer));
  await Claim.findByIdAndUpdate(req.params.id, { $push: { attachments: url } }); res.json({ ok: true, url });
});
export const reports = Router(); reports.use(authenticate, allow("admin", "analyst", "officer"));
const PY = () => process.env.INTELLIGENCE_URL || "http://127.0.0.1:8000";
const py = async (p: string) => { try { return await (await fetch(PY() + p)).json(); } catch { return null; } };
type Rep = { title: string; summary: [string, string | number][]; columns: string[]; rows: (string | number)[][]; method: string };
const money = (n: number) => "INR " + Math.round(n).toLocaleString("en-IN");
async function build(type: string, q: Record<string, string>): Promise<Rep | null> {
  const f: any = {}; if (q.family) f.family = q.family; if (q.manufacturer) f.manufacturer = q.manufacturer;
  if (q.from || q.to) f.filedOn = { ...(q.from && { $gte: new Date(q.from) }), ...(q.to && { $lte: new Date(q.to + "T23:59:59Z") }) };
  const mo = [{ $match: f }, { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$filedOn" } }, n: { $sum: 1 }, cost: { $sum: "$cost" } } }, { $sort: { _id: 1 } }] as any[];
  if (type === "claims-summary") { const cs: any[] = await Claim.find(f).sort({ filedOn: -1 }).limit(5000).populate("customer", "name").lean(); const st: Record<string, number> = {}; cs.forEach(c => (st[c.status] = (st[c.status] || 0) + 1));
    return { title: "Claim Summary Report", summary: [["Claims in selection", cs.length], ...Object.entries(st).map(([k, v]) => [k, v] as [string, number]), ["Total repair expenditure", money(cs.reduce((s, c) => s + (c.cost || 0), 0))]], columns: ["Claim", "Date", "Customer", "Product", "Manufacturer", "Symptoms", "Status", "Priority", "Cost (INR)"],
      rows: cs.map(c => [c.code, c.filedOn.toISOString().slice(0, 10), c.customer?.name, c.model, c.manufacturer, (c.symptoms || []).join("; "), c.status, c.priority, c.cost]), method: "Counts taken directly from the claims collection with the selected filters." }; }
  if (type === "expenditure") { const r: any[] = await Claim.aggregate(mo); return { title: "Warranty Expenditure Report", summary: [["Total", money(r.reduce((s, x) => s + x.cost, 0))], ["Months", r.length]], columns: ["Month", "Claims", "Repair cost (INR)"], rows: r.map(x => [x._id, x.n, x.cost]), method: "Sum of recorded repair cost on approved/resolved claims, grouped by month filed." }; }
  if (type === "failure-trends") { const r: any[] = await Claim.aggregate([{ $match: f }, { $group: { _id: { m: { $dateToString: { format: "%Y-%m", date: "$filedOn" } }, f: "$family" }, n: { $sum: 1 } } }, { $sort: { "_id.m": 1 } }]); return { title: "Failure Trend Report", summary: [["Data points", r.length]], columns: ["Month", "Category", "Claims"], rows: r.map(x => [x._id.m, x._id.f, x.n]), method: "Monthly claim counts per product category." }; }
  if (type === "product-reliability" || type === "manufacturer-performance") { const d = await py("/reliability/products"); if (!d) return null;
    if (type === "product-reliability") return { title: "Product Reliability Report", summary: [["Products", d.products.length], ["Lowest index", `${d.products[0].name} (${d.products[0].score})`]], columns: ["Product", "Manufacturer", "Category", "Units", "Claims", "Claims/unit", "Repeat rate", "Repair cost (INR)", "Index", "Risk"], rows: d.products.map((p: any) => [p.name, p.manufacturer, p.family, p.units, p.claims, p.claim_rate, p.repeat_rate, p.cost, p.score, p.risk]), method: d.method };
    return { title: "Manufacturer Performance Report", summary: [["Manufacturers", d.manufacturers.length]], columns: ["Manufacturer", "Products", "Units", "Claims", "Claims/unit", "Repair cost (INR)", "Weighted index"], rows: d.manufacturers.map((m: any) => [m.manufacturer, m.products, m.units, m.claims, m.claim_rate, m.cost, m.score]), method: d.method }; }
  if (type === "fp-growth") { const d = await py("/fp-growth/mine?" + new URLSearchParams({ min_support: q.min_support || "0.03", min_confidence: q.min_confidence || "0.5", family: q.family || "", manufacturer: q.manufacturer || "", start: q.from || "", end: q.to || "" })); if (!d) return null;
    return { title: "FP-Growth Discovery Report", summary: [["Claims mined", d.n], ["Frequent itemsets", d.n_itemsets], ["Association rules", d.rules.length], ["Min support", q.min_support || "0.03"]], columns: ["Antecedent", "Consequent", "Support", "Confidence", "Lift"], rows: d.rules.map((r: any) => [r.antecedent.join(" + "), r.consequent.join(" + "), r.support.toFixed(4), r.confidence.toFixed(3), r.lift.toFixed(2)]), method: d.note }; }
  if (type === "duplicates") { const d = await py("/similarity/pairs?threshold=0.8&top=60"); if (!d) return null; return { title: "Duplicate Detection Report", summary: [["Candidate pairs (same product, different customers)", d.total_candidates], ["Shown", d.pairs.length]], columns: ["Claim A", "Claim B", "Product", "Similarity", "Text A"], rows: d.pairs.map((p: any) => [p.a, p.b, p.model, p.similarity, p.a_text]), method: "TF-IDF (1-2 grams) + cosine similarity; candidates need officer review and are never auto-rejected." }; }
  return null;
}
reports.get("/:type", async (req, res) => {
  const rep = await build(req.params.type, req.query as any); if (!rep) return res.status(404).json({ ok: false, error: "Unknown report, or analytics service unavailable" }); const fmt = String(req.query.fmt || "csv");
  if (fmt === "csv") { const cell = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`; return res.type("text/csv").send([rep.columns.map(cell).join(","), ...rep.rows.map(r => r.map(cell).join(","))].join("\n")); }
  if (fmt === "xlsx") { const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet("Report"); ws.columns = rep.columns.map(c => ({ header: c, key: c, width: 20 })); ws.addRows(rep.rows); res.type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"); await wb.xlsx.write(res); return res.end(); }
  const d = new PDFDocument({ margin: 40, size: "A4", layout: rep.columns.length > 6 ? "landscape" : "portrait" }); res.type("application/pdf"); d.pipe(res); const W = d.page.width - 80;
  d.rect(0, 0, d.page.width, 6).fill("#2f5bea"); d.fillColor("#121a2b").fontSize(9).text("WARRANTYIQ", 40, 24, { characterSpacing: 2 }); d.fontSize(22).text(rep.title, 40, 40);
  d.fontSize(9).fillColor("#6b7080").text(`Generated ${new Date().toISOString().slice(0, 10)} · synthetic demonstration data · filters: ${["family", "manufacturer", "from", "to"].filter(k => (req.query as any)[k]).map(k => `${k}=${(req.query as any)[k]}`).join(", ") || "none"}`, 40, 70);
  let y = 95; d.fillColor("#121a2b").fontSize(11); rep.summary.forEach(([k, v]) => { d.fillColor("#6b7080").text(String(k), 40, y, { width: 200, continued: false }); d.fillColor("#121a2b").text(String(v), 250, y); y += 16; });
  y += 8; const cw = W / rep.columns.length; const row = (cells: any[], bold: boolean) => { if (y > d.page.height - 70) { d.addPage(); y = 40; } d.fontSize(7.5).fillColor(bold ? "#fff" : "#202126"); if (bold) d.rect(40, y - 3, W, 14).fill("#121a2b").fillColor("#fff");
    cells.forEach((c, i) => d.fillColor(bold ? "#fff" : "#202126").text(String(c ?? "").slice(0, 38), 42 + i * cw, y, { width: cw - 4, height: 10, ellipsis: true })); y += 14; };
  row(rep.columns, true); rep.rows.slice(0, 60).forEach(r => row(r, false)); if (rep.rows.length > 60) { y += 4; d.fillColor("#6b7080").text(`… ${rep.rows.length - 60} more rows in the CSV/Excel export.`, 40, y); y += 14; }
  y += 10; if (y > d.page.height - 90) { d.addPage(); y = 40; } d.fontSize(8).fillColor("#6b7080").text("Methodology & interpretation: " + rep.method, 40, y, { width: W }); d.end();
});

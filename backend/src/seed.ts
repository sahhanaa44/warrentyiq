import "dotenv/config"; import mongoose from "mongoose"; import bcrypt from "bcryptjs";
import { User, Product, Batch, Registration, Claim, Notification, Audit } from "./models";
const PW = "Demo@12345", ALIASES: Record<string, string> = {};
export async function seedAll() {
  const ds: any = await (await fetch((process.env.INTELLIGENCE_URL || "http://127.0.0.1:8000") + "/dataset")).json();
  await Promise.all([User, Product, Batch, Registration, Claim, Notification, Audit].map((m: any) => m.deleteMany({})));   // repeatable: always rebuilds from scratch, never duplicates
  const hash = await bcrypt.hash(PW, 10), locked = await bcrypt.hash(Math.random().toString(36), 4);
  const staff = await User.insertMany([["Demo Officer", "officer"], ["Demo Admin", "admin"], ["Demo Analyst", "analyst"]].map(([n, role]) => ({ name: n, role, email: `${role}@warrantyiq.demo`, passwordHash: hash, demo: true })));
  const officer = staff[0], extra = await User.insertMany(["Meera Raghavan", "Karan Bhatia", "Nadia Farooq"].map((n, i) => ({ name: n, role: "officer", email: `officer${i + 2}@mail.example`, passwordHash: locked })));
  const officers = [officer, ...extra];
  const prods: any[] = await Product.insertMany(ds.products.map((p: any) => ({ ...p, model: p.name })));
  const pmap = new Map(prods.map(p => [p.code, p]));
  const regCount: Record<string, number> = {}; ds.registrations.forEach((r: any) => (regCount[r.batch] = (regCount[r.batch] || 0) + 1));
  const batches: any[] = await Batch.insertMany(Object.entries(regCount).map(([code, units]) => ({ code, product: pmap.get(code.split("-B")[0])!._id, units })));
  const bmap = new Map(batches.map(b => [b.code, b]));
  const users: any[] = await User.insertMany(ds.customers.map((c: any, i: number) => i === 0
    ? { name: "Demo Customer", email: "customer@warrantyiq.demo", passwordHash: hash, role: "customer", customerId: c.id, city: c.city, region: c.region, demo: true }
    : { name: c.name, email: c.email, passwordHash: locked, role: "customer", customerId: c.id, city: c.city, region: c.region }));
  const umap = new Map(users.map(u => [u.customerId, u]));
  const regs: any[] = await Registration.insertMany(ds.registrations.map((g: any) => ({ customer: umap.get(g.customer)._id, product: pmap.get(g.productId)!._id, batch: bmap.get(g.batch)!._id, serial: g.serial, purchasedOn: new Date(g.purchasedOn) })));
  const rmap = new Map(regs.map(r => [r.serial, r]));
  const day = 864e5, FLOW: Record<string, string[]> = { submitted: ["submitted"], under_review: ["submitted", "under_review"], approved: ["submitted", "under_review", "approved"], rejected: ["submitted", "under_review", "rejected"], resolved: ["submitted", "under_review", "approved", "resolved"] };
  const docs = ds.claims.map((c: any, i: number) => { const filed = new Date(c.date + "T09:00:00Z"), off = officers[i % officers.length]; const steps = FLOW[c.status];
    const history = steps.map((s, k) => ({ status: s, by: k === 0 ? umap.get(c.customer)._id : off._id, at: new Date(+filed + (k === 0 ? 0 : k === steps.length - 1 && c.resolutionDays ? c.resolutionDays * day : k * 2 * day)), note: s === "rejected" ? "Failure not covered under warranty terms" : undefined }));
    return { code: c.id, customer: umap.get(c.customer)._id, registration: rmap.get(c.serial)._id, serial: c.serial, product: pmap.get(c.productId)!._id, batch: bmap.get(c.batch)!._id, family: c.family, manufacturer: c.manufacturer, model: c.model, region: c.region, city: c.city,
      description: c.description, symptoms: c.items, status: c.status, priority: c.priority, cost: c.cost, resolutionDays: c.resolutionDays ?? undefined, assignedTo: c.status === "submitted" ? undefined : off._id, filedOn: filed, resolvedOn: c.status === "resolved" ? new Date(+filed + c.resolutionDays * day) : undefined, history }; });
  await Claim.insertMany(docs);
  const mine = docs.filter((d: any) => String(d.customer) === String(users[0]._id)).slice(-4);
  await Notification.insertMany(mine.map((d: any) => ({ user: users[0]._id, text: `Claim ${d.code} is ${d.status.replace("_", " ")}`, createdAt: d.filedOn })));
  console.log(`Seeded ${prods.length} products, ${users.length} customers, ${regs.length} registered units, ${docs.length} claims (synthetic). Demo logins (password ${PW}): customer|officer|admin|analyst @warrantyiq.demo`);
}
if (require.main === module) mongoose.connect(process.env.MONGODB_URI!).then(seedAll).then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });

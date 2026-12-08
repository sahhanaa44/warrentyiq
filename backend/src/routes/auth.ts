import { Router } from "express"; import bcrypt from "bcryptjs"; import { z } from "zod";
import { User } from "../models"; import { sign } from "../middleware/auth";
const r = Router();
r.post("/register", async (req, res) => {
  const b = z.object({ name: z.string().min(2), email: z.string().email(), password: z.string().min(8) }).safeParse(req.body);
  if (!b.success) return res.status(400).json({ ok: false, error: b.error.flatten() });
  if (await User.findOne({ email: b.data.email })) return res.status(409).json({ ok: false, error: "Email already registered" });
  const u = await User.create({ name: b.data.name, email: b.data.email, passwordHash: await bcrypt.hash(b.data.password, 10), role: "customer" });
  res.status(201).json({ ok: true, token: sign({ id: u.id, role: "customer", name: u.name }) });
});
r.post("/login", async (req, res) => {
  const u = await User.findOne({ email: String(req.body.email || "").toLowerCase() });
  if (!u || !(await bcrypt.compare(String(req.body.password || ""), u.passwordHash))) return res.status(401).json({ ok: false, error: "Invalid credentials" });
  res.json({ ok: true, token: sign({ id: u.id, role: u.role as any, name: u.name }), user: { name: u.name, role: u.role, email: u.email } });
});
export default r;

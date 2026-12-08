import "dotenv/config"; import express from "express"; import cors from "cors"; import mongoose from "mongoose";
import auth from "./routes/auth"; import { seedAll } from "./seed"; import { User } from "./models"; import insight from "./routes/insight"; import admin from "./routes/admin"; import { uploads, reports } from "./routes/files"; import claims from "./routes/claims"; import { intel, catalog } from "./routes/misc";
const app = express(); app.use(cors({ origin: (process.env.CORS_ORIGINS || "*").split(",") })); app.use(express.json());
app.get("/health", (_q, r) => r.json({ ok: true }));
app.use("/api/auth", auth); app.use("/api/uploads", uploads); app.use("/api/reports", reports); app.use("/api/claims", claims); app.use("/api/analytics", intel); app.use("/api", insight); app.use("/api", admin); app.use("/api", catalog);
async function autoSeed() {   // first start: load the synthetic sample workspace once the analytics service is reachable
  if (process.env.AUTO_SEED === "false" || (await User.countDocuments()) > 0) return;
  for (let i = 0; i < 20; i++) { try { await seedAll(); console.log("Sample workspace loaded."); return; } catch (e: any) { console.log(`Auto-seed waiting for the analytics service (${i + 1}/20): ${e.message}`); await new Promise(r => setTimeout(r, 15000)); } }
}
mongoose.connect(process.env.MONGODB_URI!).then(() => { app.listen(+(process.env.PORT || 4000), () => console.log("WarrantyIQ API up")); autoSeed(); });

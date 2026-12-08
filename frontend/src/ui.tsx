import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { api } from "./api";
export const C = { cobalt: "#24449a", violet: "#6b58c9", teal: "#1f8a7a", amber: "#b4842c", red: "#b3261e", slate: "#9aa3b8", navy: "#10173a" };
export const PALETTE = [C.cobalt, C.amber, C.teal, C.violet, "#5b8fd0", C.red, "#8c93a8"];
export function useGet<T = any>(path: string | null, deps: any[] = []) {
  const [d, setD] = useState<T | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { if (!path) { setD(null); return; } let live = true; setBusy(true); setErr(""); api<T>(path).then(x => live && setD(x)).catch(e => live && setErr(e.message)).finally(() => live && setBusy(false)); return () => { live = false; }; }, [path, ...deps]);
  return { d, err, busy };
}
const ToastCtx = createContext<(m: string, kind?: "ok" | "err") => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<{ id: number; m: string; kind: string }[]>([]);
  const [waking, setWaking] = useState(false); useEffect(() => { const a = () => setWaking(true), b = () => setWaking(false); window.addEventListener("wiq-wake", a); window.addEventListener("wiq-awake", b); return () => { window.removeEventListener("wiq-wake", a); window.removeEventListener("wiq-awake", b); }; }, []);
  const push = useCallback((m: string, kind: "ok" | "err" = "ok") => { const id = Date.now() + Math.random(); setList(l => [...l, { id, m, kind }]); setTimeout(() => setList(l => l.filter(x => x.id !== id)), 3800); }, []);
  return <ToastCtx.Provider value={push}>{children}<div className="toasts">{waking && <div className="toast">Waking the server — free hosting sleeps when idle, this can take up to a minute…</div>}<AnimatePresence>{list.map(t => <motion.div key={t.id} className={`toast ${t.kind}`} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }}>{t.m}</motion.div>)}</AnimatePresence></div></ToastCtx.Provider>;
}
export function CountUp({ value, decimals = 0, prefix = "", suffix = "" }: { value: number; decimals?: number; prefix?: string; suffix?: string }) {
  const [v, setV] = useState(0);
  useEffect(() => { let raf = 0; const t0 = performance.now(); const tick = (t: number) => { const p = Math.min(1, (t - t0) / 800); setV(value * (1 - Math.pow(1 - p, 3))); if (p < 1) raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf); }, [value]);
  return <>{prefix}{v.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}</>;
}
export const inr = (n: number) => "₹" + new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(n || 0);
export const inrFull = (n: number) => "₹" + Math.round(n || 0).toLocaleString("en-IN");
export const dateS = (d?: string | Date) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const TONE: Record<string, string> = { submitted: "blue", under_review: "violet", info_requested: "amber", approved: "teal", rejected: "red", resolved: "slate", high: "red", medium: "amber", low: "slate", critical: "red", normal: "slate" };
export const Badge = ({ v, label }: { v: string; label?: string }) => <span className={`badge b-${TONE[v] || "slate"}`}>{label || v.replace("_", " ")}</span>;
export const Delta = ({ v, invert, unit = "%" }: { v: number | null | undefined; invert?: boolean; unit?: string }) => v == null ? null : <span className={`delta ${Math.abs(v) < .05 ? "flat" : (v > 0) !== !!invert ? "good" : "bad"}`}>{v > 0 ? "▲" : v < 0 ? "▼" : "•"} {Math.abs(v).toFixed(1)}{unit}</span>;
export const Chips = ({ a, blue }: { a: string[]; blue?: boolean }) => <>{(a || []).map(x => <span key={x} className={`chip ${blue ? "blue" : ""}`}>{x}</span>)}</>;
export const Skeleton = ({ h = 120 }: { h?: number }) => <div className="skeleton" style={{ height: h }} />;
export const Empty = ({ title, text }: { title: string; text?: string }) => <div className="empty"><b>{title}</b>{text}</div>;
export function Card({ title, sub, right, children, className = "" }: { title?: string; sub?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{(title || right) && <div className="card-head"><div><h3>{title}</h3>{sub && <p>{sub}</p>}</div>{right}</div>}{children}</section>;
}
export const PageHead = ({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) => <div className="page-head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div><div className="fields">{children}</div></div>;
export const State = ({ busy, err, h = 200 }: { busy: boolean; err: string; h?: number }) => <>{busy && <Skeleton h={h} />}{err && <p className="err">{err}</p>}</>;
export function Drawer({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  return <AnimatePresence>{open && <><motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} /><motion.aside className="drawer" initial={{ x: 80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 80, opacity: 0 }} transition={{ type: "spring", damping: 28, stiffness: 300 }}>{children}</motion.aside></>}</AnimatePresence>;
}
export function Modal({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  return <AnimatePresence>{open && <><motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} /><motion.div className="modal" initial={{ opacity: 0, y: 20, x: "-50%" }} animate={{ opacity: 1, y: 0, x: "-50%" }} exit={{ opacity: 0, y: 20, x: "-50%" }}>{children}</motion.div></>}</AnimatePresence>;
}
export const tip = { contentStyle: { borderRadius: 10, border: "1px solid #e7e3db", boxShadow: "0 8px 24px -12px #1a203055", fontSize: 12.5 } };
export function Paginator({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
  return <div className="fields" style={{ justifyContent: "space-between", marginTop: 12 }}><span className="sub" style={{ margin: 0 }}>{total.toLocaleString()} results · page {page} of {Math.max(pages, 1)}</span><div className="fields"><button className="btn g sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>← Prev</button><button className="btn g sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next →</button></div></div>;
}

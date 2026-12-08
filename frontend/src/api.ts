const BASE = ((import.meta.env.VITE_API_URL as string) ?? "").replace(/\/$/, "");
export const session = { get token() { return localStorage.getItem("wiq_t") || ""; }, get user(): { name: string; role: string; email?: string } | null { const u = localStorage.getItem("wiq_u"); return u ? JSON.parse(u) : null; },
  set(t: string, u: unknown) { localStorage.setItem("wiq_t", t); localStorage.setItem("wiq_u", JSON.stringify(u)); }, clear() { localStorage.clear(); } };
export async function api<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const wake = setTimeout(() => window.dispatchEvent(new Event("wiq-wake")), 4000);
  const r = await fetch(BASE + path, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token}`, ...(init.headers || {}) } }).finally(() => { clearTimeout(wake); window.dispatchEvent(new Event("wiq-awake")); });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(typeof d.error === "string" ? d.error : "Request failed"); return d;
}
export const download = async (path: string, name: string) => { const r = await fetch(BASE + path, { headers: { Authorization: `Bearer ${session.token}` } }); const b = await r.blob(); const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; a.click(); };
export const qs = (o: Record<string, string | number | undefined>) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== "" && v !== undefined).map(([k, v]) => [k, String(v)])).toString();
export const BASE_URL = BASE;

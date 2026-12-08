import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { Role } from "../models";
export interface AuthUser { id: string; role: Role; name: string }
export type AuthReq = Request & { user?: AuthUser };
export const sign = (u: AuthUser) => jwt.sign(u, process.env.JWT_SECRET!, { expiresIn: "8h" });
export function authenticate(req: AuthReq, res: Response, next: NextFunction) {
  const h = req.headers.authorization || "";
  try { req.user = jwt.verify(h.replace("Bearer ", ""), process.env.JWT_SECRET!) as AuthUser; next(); }
  catch { res.status(401).json({ ok: false, error: "Authentication required" }); }
}
export const allow = (...roles: Role[]) => (req: AuthReq, res: Response, next: NextFunction) =>
  req.user && roles.includes(req.user.role) ? next() : res.status(403).json({ ok: false, error: "Forbidden for your role" });

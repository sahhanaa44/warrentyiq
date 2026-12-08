import test from "node:test"; import assert from "node:assert";
process.env.JWT_SECRET = "t";
import { allow, sign, authenticate } from "./middleware/auth";
const run = (role: string, ...allowed: any[]) => { let code = 0, nexted = false; const req: any = { headers: { authorization: "Bearer " + sign({ id: "1", role: role as any, name: "x" }) } };
  const res: any = { status: (c: number) => ({ json: () => { code = c; } }) };
  authenticate(req, res, () => allow(...allowed)(req, res, () => { nexted = true; })); return { code, nexted }; };
test("admin allowed on admin route", () => assert.equal(run("admin", "admin").nexted, true));
test("customer blocked on admin route", () => assert.equal(run("customer", "admin").code, 403));
test("missing token gives 401", () => { let c = 0; authenticate({ headers: {} } as any, { status: (x: number) => ({ json: () => { c = x; } }) } as any, () => {}); assert.equal(c, 401); });

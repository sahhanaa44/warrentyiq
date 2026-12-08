"""Relational SYNTHETIC warranty dataset: customers -> registrations (units) -> claims. Seeded, deterministic. Manufacturers are fictional."""
import random, datetime as dt
from functools import lru_cache
END, START = dt.date(2026, 12, 2), dt.date(2024, 1, 1)
CATALOGUE = [  # code, name, family, manufacturer, price(INR), warranty months, failure weight, popularity
 ("P-W01","WashPro X8","Washer","Aerolux",42000,24,1.5,1.3),("P-W02","WashPro X5","Washer","Aerolux",31000,24,1.0,1.0),("P-W03","AquaSpin 700","Washer","NovaHaus",27500,12,1.2,1.0),("P-W04","TidalDrum Eco","Washer","Kestrel Home",36000,24,.8,.8),
 ("P-R01","CoolMax 400","Refrigerator","Brightwell",48000,36,1.3,1.2),("P-R02","CoolMax 250","Refrigerator","Brightwell",29000,24,1.0,1.0),("P-R03","FrostLine 500","Refrigerator","Orion Appliances",55000,36,.7,.8),("P-R04","ChillCore 300","Refrigerator","NovaHaus",33000,24,1.1,1.0),
 ("P-M01","BlendMaster G3","Mixer","Kestrel Home",6500,12,1.4,1.2),("P-M02","PulseMix 600","Mixer","Orion Appliances",5200,12,.9,1.0),("P-M03","JuiceWorks Pro","Mixer","Aerolux",7800,24,1.0,.9),
 ("P-A01","BreezeCool 1.5T","Air Conditioner","Orion Appliances",41000,36,1.1,1.0),("P-A02","ArcticPure 2T","Air Conditioner","Brightwell",58000,36,.8,.7),
 ("P-O01","CrispWave 25L","Microwave","Kestrel Home",11500,12,1.0,.9),("P-O02","HeatSense 30L","Microwave","NovaHaus",14500,24,1.2,.9)]
PATTERNS = {"Washer": [(["Motor Noise","Belt Wear","Excess Vibration"],.30),(["Seal Damage","Water Leakage"],.22),(["Motor Noise","Belt Wear"],.08)],
 "Refrigerator": [(["Compressor Trip","Cooling Loss"],.34),(["Door Seal Wear","Frost Buildup"],.18)],
 "Mixer": [(["Blade Jam","Motor Heating"],.36),(["Jar Crack","Lid Lock Failure"],.15)],
 "Air Conditioner": [(["Gas Leak","Cooling Loss"],.30),(["Compressor Trip","Excess Vibration"],.20)],
 "Microwave": [(["Magnetron Fault","No Heating"],.32),(["Door Latch Failure","Spark Arcing"],.15)]}
NOISE = ["Display Error","Power Failure","Button Fault","Control Board Fault","Unusual Smell","Fuse Blown","Cable Damage","Panel Scratch","Door Hinge Loose","Timer Fault","Sensor Drift","Drain Clog"]
CRITICAL = {"Compressor Trip","Motor Heating","Water Leakage","Power Failure","Fuse Blown","Gas Leak","Magnetron Fault","Spark Arcing"}
FIRST = "Aarav Vivaan Aditya Arjun Karthik Rahul Suresh Ramesh Vikram Naveen Priya Ananya Divya Meera Lakshmi Kavya Sneha Pooja Nisha Revathi Harini Deepa Sanjay Mohan Gokul Ishaan Tara Farah Imran Zoya Joseph Maria Daniel Grace".split()
LAST = "Iyer Nair Reddy Sharma Patel Menon Pillai Kumar Rao Gupta Singh Das Banerjee Khan Joshi Naidu Krishnan Subramanian Chatterjee Fernandes Mehta Verma Shetty Kulkarni".split()
CITIES = [("Chennai","South",5),("Coimbatore","South",2),("Bengaluru","South",3),("Hyderabad","South",2),("Kochi","South",1),("Mumbai","West",3),("Pune","West",2),("Ahmedabad","West",1),("Delhi","North",3),("Lucknow","North",1),("Jaipur","North",1),("Chandigarh","North",1),("Kolkata","East",2),("Bhubaneswar","East",1),("Patna","East",1)]
OPEN = ["Customer reports","Unit shows","We noticed","Since last week the unit has","Owner complains of","Reported issue:","The appliance has been giving","Noticed during daily use:"]
CLOSE = [" and it keeps happening.", " intermittently, getting worse.", " after about a month of use.", ", please arrange a technician.", " even after a restart.", ". Needs inspection.", ", started suddenly.", " since the last service."]

@lru_cache(maxsize=4)
def build(seed=42):
    r = random.Random(seed); P = {p[0]: p for p in CATALOGUE}; codes = [p[0] for p in CATALOGUE]; pop = [p[7] for p in CATALOGUE]
    custs, regs, claims, used = [], [], [], set()
    for ci in range(1400):
        while True:
            nm = f"{r.choice(FIRST)} {r.choice('ABCDEGHJKMNPRSTV')}. {r.choice(LAST)}"
            if nm not in used: used.add(nm); break
        city, region, _ = r.choices(CITIES, [c[2] for c in CITIES])[0]
        custs.append({"id": f"CU-{ci+1:04d}", "name": nm, "email": f"{nm.split()[0].lower()}.{nm.split()[-1].lower()}{ci+1}@mail.example", "city": city, "region": region})
        picks = ["P-W01", "P-R01", "P-M01"] if ci == 0 else r.choices(codes, pop, k=r.choices([1, 2, 3], [.62, .28, .10])[0])
        for k, pc in enumerate(picks):
            pd = START + dt.timedelta(days=int((r.random() ** .8) * ((END - START).days - 40)))
            if ci == 0: pd = dt.date(2025, 3 + k * 2, 12)
            days = (pd - START).days; batch = f"{pc}-B{1 + (days >= 350) + (days >= 700)}"
            regs.append({"serial": f"{pc[2:]}-{len(regs)+1:05d}", "customer": custs[-1]["id"], "productId": pc, "batch": batch, "purchasedOn": pd.isoformat()})
    cmap = {c["id"]: c for c in custs}
    for g in regs:
        p = P[g["productId"]]; pd = dt.date.fromisoformat(g["purchasedOn"]); span = min(p[5] * 30, (END - pd).days) - 14
        if span <= 0: continue
        n = sum(r.random() < min(.85, .40 * p[6] * min(1, span / 300)) for _ in range(3))
        if g["customer"] == "CU-0001" and g["productId"] != "P-M01": n = max(n, 1)
        dates = sorted(pd + dt.timedelta(days=14 + int((r.random() ** 1.2) * span)) for _ in range(n))
        for i, d in enumerate(dates):
            fam = p[2]; items = []; x = r.random(); acc = 0
            for combo, w in PATTERNS[fam]:
                acc += w
                if x < acc: items = list(combo); break
            if items and r.random() < .15: items.pop(r.randrange(len(items)))
            if p[1] == "WashPro X8" and g["batch"].endswith("B2") and d > dt.date(2026, 3, 1) and r.random() < .5: items = ["Motor Noise", "Belt Wear", "Excess Vibration"]
            if p[1] == "CoolMax 400" and g["batch"].endswith("B3") and d > dt.date(2026, 7, 20) and r.random() < .85: items = ["Compressor Trip", "Door Seal Wear", "Frost Buildup"]
            items = sorted(set(items + r.sample(NOISE, r.choice([0, 1, 1, 2])))) or [r.choice(NOISE)]
            crit = any(s in CRITICAL for s in items); sc = 2 * crit + (len(items) >= 3) + i
            pr = "high" if sc >= 2 else "medium" if sc >= 1 else "low"
            if r.random() < .1: pr = r.choice(["low", "medium", "high"])
            age = (END - d).days
            W = [.02, .04, .17, .17, .60] if age > 60 else [.07, .20, .13, .30, .30] if age > 20 else [.38, .35, .05, .15, .07]
            st = r.choices(["submitted", "under_review", "rejected", "approved", "resolved"], W)[0]
            cost = int(round(p[4] * r.uniform(.04, .20) * (1.4 if crit else 1), -1)) if st in ("approved", "resolved") else 0
            res = 3 + {"high": 0, "medium": 3, "low": 6}[pr] + r.randint(0, 9) if st == "resolved" else None
            desc = f"{r.choice(OPEN)} {' and '.join(s.lower() for s in items[:3])} on the {p[1]}{r.choice(CLOSE)}"
            claims.append({"customer": g["customer"], "serial": g["serial"], "productId": p[0], "model": p[1], "family": fam, "manufacturer": p[3], "batch": g["batch"], "region": cmap[g["customer"]]["region"],
                           "city": cmap[g["customer"]]["city"], "date": d.isoformat(), "items": items, "description": desc, "status": st, "priority": pr, "cost": cost, "resolutionDays": res, "ageDays": (d - pd).days})
    claims.sort(key=lambda c: (c["date"], c["serial"]))
    for i, c in enumerate(claims): c["id"] = f"C{i+1:05d}"
    prods = [{"code": p[0], "name": p[1], "family": p[2], "manufacturer": p[3], "price": p[4], "warrantyMonths": p[5]} for p in CATALOGUE]
    return {"synthetic": True, "customers": custs, "products": prods, "registrations": regs, "claims": claims}

def generate(n=None, seed=42):
    c = build(seed)["claims"]; return [dict(x) for x in (c[:n] if n else c)]

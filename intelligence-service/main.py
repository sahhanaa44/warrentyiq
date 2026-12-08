import os, datetime as dt
from collections import Counter, defaultdict
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from fpgrowth import fp_growth, apriori, rules, build_tree, tree_json
from gen_data import build, CRITICAL
from ml import similar, cluster as _cluster, train as _train
app = FastAPI(title="WarrantyIQ Intelligence Service")
app.add_middleware(CORSMiddleware, allow_origins=os.getenv("CORS_ORIGINS", "*").split(","), allow_methods=["*"], allow_headers=["*"])
DS = build(); DATA = DS["claims"]; UNITS = Counter(r["productId"] for r in DS["registrations"]); PROD = {p["code"]: p for p in DS["products"]}; END = dt.date(2026, 12, 2)

def subset(family="", model="", batch="", start="", end="", manufacturer=""):
    return [c for c in DATA if (not family or c["family"] == family) and (not model or c["model"] == model) and (not batch or c["batch"] == batch) and (not manufacturer or c["manufacturer"] == manufacturer)
            and (not start or c["date"] >= start) and (not end or c["date"] <= end)]
def fmt(s, n): return [{"items": sorted(k), "count": v, "support": v / n, "size": len(k)} for k, v in sorted(s.items(), key=lambda kv: (-kv[1], sorted(kv[0])))]
def mc_of(sup, n): return max(1, -(-int(sup * n * 1e6) // 10**6))

@app.get("/health")
def health(): return {"ok": True, "claims": len(DATA), "customers": len(DS["customers"]), "synthetic": True}
@app.get("/dataset")
def dataset(): return DS
@app.get("/meta")
def meta(): return {"families": sorted({c["family"] for c in DATA}), "models": sorted({c["model"] for c in DATA}), "batches": sorted({c["batch"] for c in DATA}), "manufacturers": sorted({c["manufacturer"] for c in DATA}), "regions": sorted({c["region"] for c in DATA})}
@app.get("/summary")
def summary():
    f = Counter(i for c in DATA for i in c["items"])
    return {"claims": len(DATA), "monthly": sorted(Counter(c["date"][:7] for c in DATA).items()), "top_symptoms": f.most_common(10), "by_family": Counter(c["family"] for c in DATA)}

@app.get("/fp-growth/mine")
def mine(min_support: float = .03, min_confidence: float = .5, min_lift: float = 1.0, max_len: int = 4, family: str = "", model: str = "", batch: str = "", manufacturer: str = "", start: str = "", end: str = ""):
    sub = subset(family, model, batch, start, end, manufacturer); tx = [c["items"] for c in sub]; n = len(tx)
    s, st = fp_growth(tx, min_support, max_len); its = fmt(s, n)[:150]
    for it in its:
        ms = [c for c in sub if set(it["items"]) <= set(c["items"])]
        it["families"] = [k for k, _ in Counter(c["family"] for c in ms).most_common(3)]; it["models"] = [k for k, _ in Counter(c["model"] for c in ms).most_common(2)]
    rl = [r for r in rules(s, n, min_confidence) if r["lift"] >= min_lift][:120]
    for r in rl:
        r["interpretation"] = (f"When {' + '.join(r['antecedent'])} is reported, {' + '.join(r['consequent'])} is also reported in {r['confidence']:.0%} of those claims; the full combination appears in {r['support']:.1%} of the {n} selected claims. "
                               f"Lift {r['lift']:.2f} means they co-occur {'more' if r['lift'] > 1 else 'less'} often than if they were independent (co-occurrence, not proof of cause).")
    return {**st, "unique_items": len({i for t in tx for i in t}), "itemsets": its, "n_itemsets": len(s), "rules": rl, "note": "Lift > 1 means co-occurrence above an independence baseline. It does not prove causation."}
@app.get("/fp-growth/tree")
def tree(min_support: float = .03, family: str = "", model: str = "", batch: str = "", manufacturer: str = "", start: str = "", end: str = ""):
    tx = [set(c["items"]) for c in subset(family, model, batch, start, end, manufacturer)]; mc = mc_of(min_support, len(tx))
    root, header, freq = build_tree([(t, 1) for t in tx], mc)
    return {"min_count": mc, "tree": tree_json(root, freq), "header": {i: freq[i] for i in sorted(freq, key=lambda i: -freq[i])}}
@app.get("/fp-growth/conditional-patterns")
def cond(item: str, min_support: float = .03, family: str = "", model: str = "", batch: str = "", manufacturer: str = "", start: str = "", end: str = ""):
    tx = [set(c["items"]) for c in subset(family, model, batch, start, end, manufacturer)]; _, header, _ = build_tree([(t, 1) for t in tx], mc_of(min_support, len(tx))); out, node = [], header.get(item)
    while node:
        p, path = node.parent, []
        while p.item is not None: path.append(p.item); p = p.parent
        if path: out.append({"path": path[::-1], "count": node.count})
        node = node.link
    return {"item": item, "conditional_pattern_base": out}
@app.get("/algorithms/compare")
def compare(min_support: float = .03, max_len: int = 4, family: str = ""):
    out = []
    for size in (250, 500, 1000, 2000):
        tx = [c["items"] for c in subset(family)][:size]; f, fs = fp_growth(tx, min_support, max_len); a, as_ = apriori(tx, min_support, max_len)
        out.append({"transactions": len(tx), "fp_seconds": fs["seconds"], "apriori_seconds": as_["seconds"], "apriori_candidates": as_["candidates"], "fp_itemsets": len(f), "apriori_itemsets": len(a), "identical": f == a})
    return {"runs": out, "method": "Wall-clock perf_counter, same data/thresholds, single process. Times are machine-dependent."}

class SimReq(BaseModel): description: str; model: str = ""; top: int = 8; threshold: float = 0.15
@app.post("/similarity/check")
def sim(r: SimReq): return {"matches": similar(DATA, f"{r.model} {r.description}".strip(), r.top, r.threshold), "scanned": len(DATA), "threshold": r.threshold, "note": "Similarity is advisory; an officer decides."}
@app.get("/clustering/run")
def clus(eps: float = 1.0, min_samples: int = 8, family: str = ""): return _cluster(subset(family), eps, min_samples)
@app.get("/prediction/train")
def tr(): return _train(DATA)
@app.get("/trends/analyse")
def trends(min_support: float = .03, family: str = ""):
    tx = subset(family); mid = sorted(c["date"] for c in tx)[len(tx) // 2]
    a, b = [c["items"] for c in tx if c["date"] < mid], [c["items"] for c in tx if c["date"] >= mid]; fa, _ = fp_growth(a, min_support, 3); fb, _ = fp_growth(b, min_support, 3); out = []
    for s in set(fa) | set(fb):
        if len(s) < 2: continue
        pa, pb = fa.get(s, 0) / max(len(a), 1), fb.get(s, 0) / max(len(b), 1)
        out.append({"items": sorted(s), "before": pa, "after": pb, "change_pct": None if pa == 0 else (pb - pa) / pa * 100, "status": "emerging" if pa < min_support <= pb else "declining" if pb < min_support <= pa else "persistent"})
    return {"split_date": mid, "patterns": sorted(out, key=lambda x: -(x["after"] - x["before"]))}
@app.get("/heatmap")
def heatmap(by: str = "model"):
    rows = defaultdict(Counter)
    for c in DATA:
        for i in c["items"]: rows[c[by]][i] += 1
    cols = [k for k, _ in Counter(i for c in DATA for i in c["items"]).most_common(14)]
    return {"rows": sorted(rows), "cols": cols, "cells": [[rows[r][k] for k in cols] for r in sorted(rows)], "by": by}

def prod_stats():
    cut = (END - dt.timedelta(days=120)).isoformat(); prev = (END - dt.timedelta(days=240)).isoformat(); out = []
    for code, p in PROD.items():
        cs = [c for c in DATA if c["productId"] == code]; n = len(cs); u = UNITS[code] or 1; ser = Counter(c["serial"] for c in cs)
        rate = n / u; crit = sum(any(i in CRITICAL for i in c["items"]) for c in cs) / max(n, 1); rep = sum(v > 1 for v in ser.values()) / u; cost = sum(c["cost"] for c in cs)
        rs = [c["resolutionDays"] for c in cs if c["resolutionDays"]]; cur = sum(c["date"] > cut for c in cs); old = sum(prev < c["date"] <= cut for c in cs); trend = (cur - old) / old if old else 0
        score = round(100 * (1 - (.40 * min(rate / 2, 1) + .20 * crit + .15 * min(rep * 2, 1) + .15 * min(cost / u / (p["price"] * .25), 1) + .10 * min(max(trend, 0), 1))), 1)
        out.append({**p, "units": u, "claims": n, "claim_rate": round(rate, 3), "repeat_rate": round(rep, 3), "critical_share": round(crit, 3), "cost": cost, "avg_resolution_days": round(sum(rs) / len(rs), 1) if rs else None,
                    "recent_claims": cur, "previous_claims": old, "trend_pct": round(trend * 100, 1), "score": score, "top_symptoms": [k for k, _ in Counter(i for c in cs for i in c["items"]).most_common(3)]})
    sc = sorted(x["score"] for x in out); lo, hi = sc[len(sc) // 3], sc[2 * len(sc) // 3]
    for x in out: x["risk"] = "high" if x["score"] < lo else "medium" if x["score"] < hi else "low"
    return out
@app.get("/reliability/products")
def rel_products():
    ps = prod_stats(); m = defaultdict(lambda: {"units": 0, "claims": 0, "cost": 0, "w": 0.0, "products": 0})
    for x in ps:
        a = m[x["manufacturer"]]; a["units"] += x["units"]; a["claims"] += x["claims"]; a["cost"] += x["cost"]; a["w"] += x["score"] * x["units"]; a["products"] += 1
    mon = [{"manufacturer": k, "units": v["units"], "claims": v["claims"], "claim_rate": round(v["claims"] / v["units"], 3), "cost": v["cost"], "score": round(v["w"] / v["units"], 1), "products": v["products"]} for k, v in m.items()]
    fam = Counter(c["family"] for c in DATA); cat = defaultdict(Counter)
    for c in DATA: cat[c["family"]][c["items"][0]] += 1
    return {"products": sorted(ps, key=lambda x: x["score"]), "manufacturers": sorted(mon, key=lambda x: x["score"]), "families": [{"family": k, "claims": v} for k, v in fam.most_common()],
            "monthly_by_manufacturer": sorted(Counter((c["date"][:7], c["manufacturer"]) for c in DATA).items()),
            "method": "Index = 100 x (1 - [0.40 claims/unit (cap 2) + 0.20 critical-symptom share + 0.15 repeat-failure rate (x2, cap 1) + 0.15 repair cost per unit vs 25% of price + 0.10 recent claim growth]). Documented heuristic, not a validated reliability metric. Risk = score tercile."}
@app.get("/quality")
def quality():
    ids = Counter(c["id"] for c in DATA); sig = Counter((c["serial"], c["date"], tuple(c["items"])) for c in DATA); regs = {r["serial"] for r in DS["registrations"]}
    return {"records": len(DATA), "customers": len(DS["customers"]), "registered_units": len(DS["registrations"]), "duplicate_ids": sum(v > 1 for v in ids.values()), "claims_without_registration": sum(c["serial"] not in regs for c in DATA),
            "exact_duplicate_claims": sum(v - 1 for v in sig.values() if v > 1), "date_range": [min(c["date"] for c in DATA), max(c["date"] for c in DATA)], "distinct_symptoms": len({i for c in DATA for i in c["items"]}), "source": "synthetic generator (seed 42)"}
@app.get("/patterns/emerging")
def emerging(min_support: float = .03, window_days: int = 120):
    cut = (END - dt.timedelta(days=window_days)).isoformat(); prev = (END - dt.timedelta(days=2 * window_days)).isoformat()
    cur = [c for c in DATA if c["date"] > cut]; old = [c for c in DATA if prev < c["date"] <= cut]; alerts = []
    fc, _ = fp_growth([c["items"] for c in cur], min_support, 3); fo, _ = fp_growth([c["items"] for c in old], min_support, 3)
    for k, v in fc.items():
        if len(k) < 2: continue
        a, b = fo.get(k, 0) / max(len(old), 1), v / max(len(cur), 1)
        if b > a * 1.25 and b - a > .005:
            ms = [c for c in cur if k <= set(c["items"])]; chg = None if a == 0 else (b - a) / a * 100
            alerts.append({"pattern": sorted(k), "previous": a, "current": b, "change_pct": chg, "claims": len(ms), "models": sorted({c["model"] for c in ms}), "batches": [x for x, _ in Counter(c["batch"] for c in ms).most_common(3)],
                           "severity": "high" if (chg is None or chg > 100) else "medium" if chg > 50 else "low"})
    signals = []
    for label, key in (("product", "model"), ("manufacturer", "manufacturer"), ("category", "family")):
        a, b = Counter(c[key] for c in cur), Counter(c[key] for c in old)
        for k, v in a.items():
            if v >= 12 and b[k] and (v - b[k]) / b[k] >= .35:
                ch = (v - b[k]) / b[k] * 100; signals.append({"kind": label, "name": k, "current": v, "previous": b[k], "change_pct": round(ch, 1), "severity": "high" if ch > 80 else "medium",
                                                              "text": f"{k} ({label}) claims rose {ch:.0f}% — {b[k]} to {v} between the two {window_days}-day windows."})
    return {"window_days": window_days, "window_end": END.isoformat(), "current_claims": len(cur), "previous_claims": len(old), "alerts": sorted(alerts, key=lambda x: -(x["current"] - x["previous"])), "signals": sorted(signals, key=lambda s: -s["change_pct"]),
            "method": "FP-Growth on the latest window vs the previous window (flag: frequency up >25% and >0.5 pp); claim-count growth flagged at >=35% with >=12 claims."}


@app.get("/similarity/pairs")
def pairs(threshold: float = .8, top: int = 30):
    import numpy as np
    from sklearn.feature_extraction.text import TfidfVectorizer
    from ml import text_of
    X = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True).fit_transform([text_of(c) for c in DATA]); S = (X @ X.T).toarray(); np.fill_diagonal(S, 0); out = []
    for i, j in zip(*np.where(np.triu(S) >= threshold)):
        a, b = DATA[i], DATA[j]
        if a["model"] == b["model"] and a["customer"] != b["customer"]: out.append({"a": a["id"], "b": b["id"], "similarity": round(float(S[i, j]), 3), "model": a["model"], "a_text": a["description"], "b_text": b["description"]})
    return {"threshold": threshold, "pairs": sorted(out, key=lambda x: -x["similarity"])[:top], "total_candidates": len(out)}

web = os.path.join(os.path.dirname(__file__), "web")
if os.path.isdir(web): app.mount("/", StaticFiles(directory=web, html=True), name="web")

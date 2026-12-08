"""TF-IDF duplicate detection, DBSCAN clustering, XGBoost priority prediction. Trained/run on the synthetic dataset."""
import numpy as np, random
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.cluster import DBSCAN
from sklearn.decomposition import PCA
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, precision_recall_fscore_support, confusion_matrix
from xgboost import XGBClassifier
from gen_data import CRITICAL

def text_of(c): return f'{c["model"]} ' + " ".join(c["items"]).lower() + " " + c.get("description", "")

def similar(data, query, top=8, threshold=0.0):
    docs = [text_of(c) for c in data]; v = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True)
    X = v.fit_transform(docs + [query]); sims = cosine_similarity(X[-1], X[:-1]).ravel(); names = v.get_feature_names_out(); qv = X[-1].toarray().ravel(); out = []
    for i in np.argsort(-sims):
        if len(out) >= top or sims[i] < threshold: break
        dv = X[i].toarray().ravel(); contrib = qv * dv; idx = np.argsort(-contrib)[:6]
        terms = [{"term": str(names[k]), "weight": round(float(contrib[k]), 4)} for k in idx if contrib[k] > 0]
        c = data[i]; out.append({"claim": c["id"], "similarity": round(float(sims[i]), 3), "terms": terms, "common_terms": [t["term"] for t in terms], "items": c["items"], "model": c["model"], "family": c["family"],
                                 "manufacturer": c["manufacturer"], "date": c["date"], "description": c["description"], "status": c["status"]})
    return out  # advisory: an officer decides; similarity never auto-rejects

def features(data):
    items = sorted({i for c in data for i in c["items"]}); idx = {i: k for k, i in enumerate(items)}
    fams = sorted({c["family"] for c in data})
    X = np.zeros((len(data), len(items) + len(fams)))
    for r, c in enumerate(data):
        for i in c["items"]: X[r, idx[i]] = 1
        X[r, len(items) + fams.index(c["family"])] = 1
    return X, items

def cluster(data, eps=1.0, min_samples=8):
    X, _ = features(data); lab = DBSCAN(eps=eps, min_samples=min_samples, metric="euclidean").fit_predict(X)
    P = PCA(2, random_state=0).fit_transform(X); clusters = {}
    for l in sorted(set(lab)):
        rows = [data[i] for i in range(len(data)) if lab[i] == l]
        from collections import Counter
        c = Counter(i for r in rows for i in r["items"]).most_common(3)
        clusters[int(l)] = {"size": len(rows), "noise": bool(l == -1), "dominant": [k for k, _ in c], "models": sorted({r["model"] for r in rows})}
    return {"params": {"eps": eps, "min_samples": min_samples, "features": "multi-hot symptoms + family, PCA(2) for display only"}, "clusters": clusters,
            "points": [{"x": float(P[i, 0]), "y": float(P[i, 1]), "label": int(lab[i])} for i in range(0, len(data), 4)]}

def train(data, seed=7):
    fams = sorted({c["family"] for c in data}); prior, rows = {}, []
    for c in sorted(data, key=lambda c: c["date"]):
        p = prior.get(c["serial"], 0); prior[c["serial"]] = p + 1                      # only EARLIER claims on the same unit -> no leakage
        rows.append(([len(c["items"]), sum(i in CRITICAL for i in c["items"]), p, fams.index(c["family"]), c["ageDays"]], {"low": 0, "medium": 1, "high": 2}[c["priority"]]))
    X = np.array([a for a, _ in rows]); y = np.array([b for _, b in rows])
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=.25, stratify=y, random_state=seed)
    m = XGBClassifier(n_estimators=120, max_depth=3, learning_rate=.1, eval_metric="mlogloss", random_state=seed).fit(Xtr, ytr); p_ = m.predict(Xte)
    pr, rc, f1, _ = precision_recall_fscore_support(yte, p_, average="macro", zero_division=0)
    names = ["n_symptoms", "n_critical_symptoms", "prior_claims_on_unit", "product_family", "unit_age_days"]
    return {"split": f"stratified 75/25, train={len(ytr)}, test={len(yte)}", "accuracy": float(accuracy_score(yte, p_)), "precision_macro": float(pr), "recall_macro": float(rc), "f1_macro": float(f1),
            "confusion_matrix": confusion_matrix(yte, p_).tolist(), "classes": ["low", "medium", "high"], "feature_importance": dict(zip(names, map(float, m.feature_importances_))),
            "caveat": "Priority labels in this demo dataset are synthetic (rule + 10% noise); metrics demonstrate the pipeline, not real-world performance."}

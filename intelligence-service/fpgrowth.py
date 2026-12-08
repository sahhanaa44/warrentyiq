"""FP-Growth and Apriori, implemented from scratch (no mlxtend)."""
from collections import defaultdict
from itertools import combinations
import time

class Node:
    __slots__ = ("item", "count", "parent", "children", "link")
    def __init__(s, item, parent): s.item, s.count, s.parent, s.children, s.link = item, 0, parent, {}, None

def build_tree(weighted, min_count):
    freq = defaultdict(int)
    for t, w in weighted:
        for i in t: freq[i] += w
    freq = {i: c for i, c in freq.items() if c >= min_count}
    root, header = Node(None, None), {}
    for t, w in weighted:
        items = sorted((i for i in t if i in freq), key=lambda i: (-freq[i], i))
        cur = root
        for i in items:
            if i not in cur.children:
                n = Node(i, cur); cur.children[i] = n
                n.link = header.get(i); header[i] = n   # header-table link chain
            cur = cur.children[i]; cur.count += w
    return root, header, freq

def _mine(header, freq, min_count, suffix, out, max_len):
    for item in sorted(freq, key=lambda i: (freq[i], i)):
        new = suffix | {item}
        out[frozenset(new)] = freq[item]
        if max_len and len(new) >= max_len: continue
        base, n = [], header[item]                       # conditional pattern base
        while n:
            path, p = [], n.parent
            while p.item is not None: path.append(p.item); p = p.parent
            if path: base.append((path, n.count))
            n = n.link
        _, h, f = build_tree(base, min_count)            # conditional FP-tree
        if f: _mine(h, f, min_count, new, out, max_len)

def fp_growth(transactions, min_support, max_len=0):
    t0, N = time.perf_counter(), len(transactions)
    mc = max(1, -(-int(min_support * N * 1e6) // 10**6)) if N else 1
    _, header, freq = build_tree([(set(t), 1) for t in transactions], mc)
    out = {}; _mine(header, freq, mc, frozenset(), out, max_len)
    return out, {"min_count": mc, "n": N, "seconds": time.perf_counter() - t0}

def apriori(transactions, min_support, max_len=0):
    t0, N = time.perf_counter(), len(transactions)
    mc = max(1, -(-int(min_support * N * 1e6) // 10**6)) if N else 1
    T = [frozenset(t) for t in transactions]; cands_total = 0
    cnt = defaultdict(int)
    for t in T:
        for i in t: cnt[frozenset([i])] += 1
    cur = {k: v for k, v in cnt.items() if v >= mc}; out = dict(cur); k = 2
    while cur and (not max_len or k <= max_len):
        keys = list(cur); cands = set()
        for a, b in combinations(keys, 2):
            u = a | b
            if len(u) == k and all(frozenset(s) in cur for s in combinations(u, k - 1)): cands.add(u)
        cands_total += len(cands); cnt = defaultdict(int)
        for t in T:
            for c in cands:
                if c <= t: cnt[c] += 1
        cur = {c: v for c, v in cnt.items() if v >= mc}; out.update(cur); k += 1
    return out, {"min_count": mc, "n": N, "candidates": cands_total, "seconds": time.perf_counter() - t0}

def rules(itemsets, n, min_conf):
    res = []
    for s, c in itemsets.items():
        if len(s) < 2: continue
        for r in range(1, len(s)):
            for a in map(frozenset, combinations(s, r)):
                b = s - a; conf = c / itemsets[a]
                if conf >= min_conf:
                    res.append({"antecedent": sorted(a), "consequent": sorted(b), "support": c / n,
                                "confidence": conf, "lift": conf / (itemsets[b] / n), "count": c})
    return sorted(res, key=lambda r: (-r["lift"], -r["confidence"]))

def tree_json(root, freq, depth=6):
    def go(n, d):
        return {"item": n.item or "ROOT", "count": n.count,
                "children": [] if d >= depth else [go(c, d + 1) for c in sorted(n.children.values(), key=lambda c: -c.count)]}
    return go(root, 0)

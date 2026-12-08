from fpgrowth import fp_growth, apriori, rules
from gen_data import generate
TX = [["a","b","c"],["a","b"],["a","c"],["b","c"],["a","b","c"],["d"]]
def test_known_example():
    s, _ = fp_growth(TX, 0.5)
    assert s[frozenset("a")] == 4 and s[frozenset("ab")] == 3 and frozenset("abc") not in s and frozenset("d") not in s
def test_matches_apriori():
    tx = [c["items"] for c in generate(600)]
    for sup in (.02, .05): assert fp_growth(tx, sup, 4)[0] == apriori(tx, sup, 4)[0]
def test_rule_metrics():
    s, _ = fp_growth(TX, 0.5); r = [x for x in rules(s, 6, .5) if x["antecedent"] == ["a"] and x["consequent"] == ["b"]][0]
    assert abs(r["support"] - .5) < 1e-9 and abs(r["confidence"] - .75) < 1e-9 and abs(r["lift"] - .75/(4/6)) < 1e-9
def test_planted_pattern_found():
    tx = [c["items"] for c in generate(2000)]
    s, _ = fp_growth(tx, .03, 4); assert frozenset(["Compressor Trip", "Cooling Loss"]) in s
def test_dataset_is_relational():
    from gen_data import build; d = build(); regs = {r["serial"] for r in d["registrations"]}; cu = {c["customer"] for c in d["claims"]}
    assert len(d["claims"]) >= 2000 and len(cu) > 300 and all(c["serial"] in regs for c in d["claims"])

def test_tfidf_finds_duplicate():
    from ml import similar
    d = generate(300); d[0]["items"] = ["Blade Jam", "Motor Heating"]; d[0]["model"] = "BlendMaster G3"; d[0]["description"] = "blade jam and motor heating on the BlendMaster G3"
    assert similar(d, "BlendMaster G3 blade jam motor heating", 3)[0]["similarity"] > .5
def test_dbscan_and_xgboost():
    from ml import cluster, train
    d = generate(1500); c = cluster(d); assert any(k != -1 for k in c["clusters"])
    t = train(d); assert t["accuracy"] > .5 and len(t["confusion_matrix"]) == 3

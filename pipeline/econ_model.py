"""Objective Economy-to-Operator probability model with out-of-sample backtest metrics."""

from typing import Any, Dict, List, Tuple


ECON_BUCKETS: List[Tuple[str, str]] = [
    ("FULL_BUY_SAVED", "Full Buy + Saved Op / >=5.4k"),
    ("FULL_BUY_FRESH", "Full Buy Fresh (4.7k-5.4k)"),
    ("HERO_OP_FORCE", "Hero Op / Half-Buy (3.9k-4.7k)"),
    ("POST_PISTOL", "Post-Pistol Bonus (R2/R14)"),
    ("LOW_ECON", "Eco / Thrifty (<3.9k)"),
]


def classify_econ_bucket(awper_bank: int, team_avg_bank: int, round_num: int, carried_op: bool) -> str:
    """Classify a round strictly from attacker-observable public scoreboard economy."""
    if round_num in (2, 14):
        return "POST_PISTOL"
    if carried_op or awper_bank >= 5400:
        return "FULL_BUY_SAVED"
    if awper_bank >= 4700 and team_avg_bank >= 3800:
        return "FULL_BUY_FRESH"
    if awper_bank >= 3900:
        return "HERO_OP_FORCE"
    return "LOW_ECON"


def compute_backtest_metrics(
    records: List[Dict[str, Any]],
    prior_probs: Dict[str, float],
    threshold: float = 0.5,
) -> Dict[str, Any]:
    """Evaluate out-of-sample Operator occurrence predictions via Accuracy, P/R, and Brier Score."""
    if not records:
        return {
            "accuracy": 0.0,
            "precision": 0.0,
            "recall": 0.0,
            "brierScore": 0.25,
            "evalRounds": 0,
        }

    tp = fp = tn = fn = 0
    brier_sum = 0.0
    for rec in records:
        p = float(prior_probs.get(rec["stateId"], 0.15))
        y = 1 if rec["hadOp"] else 0
        pred = 1 if p >= threshold else 0
        brier_sum += (p - y) ** 2
        if pred == 1 and y == 1:
            tp += 1
        elif pred == 1 and y == 0:
            fp += 1
        elif pred == 0 and y == 0:
            tn += 1
        else:
            fn += 1

    n = len(records)
    accuracy = (tp + tn) / n
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    brier = brier_sum / n
    return {
        "accuracy": round(accuracy, 3),
        "precision": round(precision, 3),
        "recall": round(recall, 3),
        "brierScore": round(brier, 3),
        "evalRounds": n,
    }


def fit_and_evaluate_econ_model(records: List[Dict[str, Any]], smoothing_alpha: float = 4.0) -> Dict[str, Any]:
    """Chronological 70/30 split fit & out-of-sample evaluation with Empirical Bayes smoothing."""
    if len(records) < 10:
        raise ValueError("Need at least 10 rounds to evaluate economy-to-Op model")

    split = int(len(records) * 0.7)
    train = records[:split]
    test = records[split:]

    global_rate = sum(1 for r in train if r["hadOp"]) / len(train)
    train_counts: Dict[str, List[int]] = {bid: [0, 0] for bid, _ in ECON_BUCKETS}
    for r in train:
        bid = r["stateId"]
        if bid in train_counts:
            train_counts[bid][1] += 1
            if r["hadOp"]:
                train_counts[bid][0] += 1

    learned_probs: Dict[str, float] = {}
    for bid, _ in ECON_BUCKETS:
        pos, tot = train_counts[bid]
        learned_probs[bid] = round((pos + smoothing_alpha * global_rate) / (tot + smoothing_alpha), 3)

    backtest = compute_backtest_metrics(test, learned_probs)

    # Full-sample summary per bucket for coach transparency
    full_counts: Dict[str, List[int]] = {bid: [0, 0] for bid, _ in ECON_BUCKETS}
    for r in records:
        bid = r["stateId"]
        if bid in full_counts:
            full_counts[bid][1] += 1
            if r["hadOp"]:
                full_counts[bid][0] += 1

    buckets_out = []
    for bid, label in ECON_BUCKETS:
        pos, tot = full_counts[bid]
        actual = round(pos / tot, 3) if tot > 0 else 0.0
        buckets_out.append({
            "stateId": bid,
            "label": label,
            "predictedProb": learned_probs[bid],
            "actualRate": actual,
            "sampleRounds": tot,
        })

    return {
        "backtest": backtest,
        "buckets": buckets_out,
    }

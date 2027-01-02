# L1: confusion matrix via a label->index map; accuracy = matches / n.
# L2: per-class precision/recall/F1 from matrix rows (truth) and columns (predictions);
#     macro = plain mean, weighted = support-weighted mean, micro = pooled TP/FP/FN.
# L3: threshold sweep counts TP/FP/TN/FN per threshold; ROC sorts by score descending,
#     emits one point per tied-score group, AUC by the trapezoid rule.


def _safe_div(a, b):
    return 0 if b == 0 else a / b


def _f1(p, r):
    return _safe_div(2 * p * r, p + r)


def _sort_labels(labels):
    if all(isinstance(l, (int, float)) and not isinstance(l, bool) for l in labels):
        return sorted(labels)
    return sorted(labels, key=str)


def _check_lengths(y_true, y_pred):
    if len(y_true) != len(y_pred):
        raise ValueError(f"length mismatch: {len(y_true)} true vs {len(y_pred)} predicted")


def confusion_matrix(y_true: List[Any], y_pred: List[Any], labels: List[Any] = None) -> dict:  # L1
    _check_lengths(y_true, y_pred)
    order = list(labels) if labels is not None else _sort_labels(list(set(y_true) | set(y_pred)))
    index = {}
    for i, label in enumerate(order):
        if label in index:
            raise ValueError(f"duplicate label {label}")
        index[label] = i
    matrix = [[0] * len(order) for _ in order]
    for t, p in zip(y_true, y_pred):
        if t not in index or p not in index:
            raise ValueError(f"label not in labels list: {t if t not in index else p}")
        matrix[index[t]][index[p]] += 1
    return {"labels": order, "matrix": matrix}


def accuracy(y_true: List[Any], y_pred: List[Any]) -> float:  # L1, L2
    _check_lengths(y_true, y_pred)
    if not y_true:
        raise ValueError("accuracy of an empty set is undefined")
    return sum(1 for t, p in zip(y_true, y_pred) if t == p) / len(y_true)


def classification_report(y_true: List[Any], y_pred: List[Any], labels: List[Any] = None) -> dict:  # L2
    cm = confusion_matrix(y_true, y_pred, labels)
    order, matrix = cm["labels"], cm["matrix"]
    n = len(order)
    sum_tp = sum_fp = sum_fn = 0
    per_class = []
    for i, label in enumerate(order):
        tp = matrix[i][i]
        row_sum = sum(matrix[i])
        col_sum = sum(matrix[j][i] for j in range(n))
        fp, fn = col_sum - tp, row_sum - tp
        sum_tp += tp
        sum_fp += fp
        sum_fn += fn
        p, r = _safe_div(tp, tp + fp), _safe_div(tp, tp + fn)
        per_class.append({"label": label, "precision": p, "recall": r, "f1": _f1(p, r), "support": row_sum})

    total_support = sum(c["support"] for c in per_class)

    def mean(k):
        return _safe_div(sum(c[k] for c in per_class), n)

    def wmean(k):
        return _safe_div(sum(c[k] * c["support"] for c in per_class), total_support)

    micro_p = _safe_div(sum_tp, sum_tp + sum_fp)
    micro_r = _safe_div(sum_tp, sum_tp + sum_fn)
    keys = ("precision", "recall", "f1")
    return {
        "perClass": per_class,
        "macro": {k: mean(k) for k in keys},
        "micro": {"precision": micro_p, "recall": micro_r, "f1": _f1(micro_p, micro_r)},
        "weighted": {k: wmean(k) for k in keys},
        "accuracy": _safe_div(sum_tp, len(y_true)),
    }


def _check_binary(y_true, scores):
    _check_lengths(y_true, scores)
    for y in y_true:
        if y not in (0, 1):
            raise ValueError(f"binary labels must be 0 or 1, got {y}")


def threshold_sweep(y_true: List[int], scores: List[float], thresholds: List[float]) -> List[dict]:  # L3
    _check_binary(y_true, scores)
    rows = []
    for threshold in thresholds:
        tp = fp = tn = fn = 0
        for y, s in zip(y_true, scores):
            positive = s >= threshold
            if y == 1:
                if positive:
                    tp += 1
                else:
                    fn += 1
            elif positive:
                fp += 1
            else:
                tn += 1
        rows.append({
            "threshold": threshold, "tp": tp, "fp": fp, "tn": tn, "fn": fn,
            "precision": _safe_div(tp, tp + fp),
            "recall": _safe_div(tp, tp + fn),
            "fpr": _safe_div(fp, fp + tn),
        })
    return rows


def roc_curve(y_true: List[int], scores: List[float]) -> dict:  # L3
    _check_binary(y_true, scores)
    pos = sum(1 for y in y_true if y == 1)
    neg = len(y_true) - pos
    if pos == 0 or neg == 0:
        raise ValueError("ROC needs at least one positive and one negative")
    order = sorted(range(len(y_true)), key=lambda i: -scores[i])
    thresholds, fpr, tpr = [math.inf], [0.0], [0.0]
    tp = fp = 0
    for k, i in enumerate(order):
        if y_true[i] == 1:
            tp += 1
        else:
            fp += 1
        # Emit a point only after the last item of a group of tied scores.
        if k + 1 < len(order) and scores[order[k + 1]] == scores[i]:
            continue
        thresholds.append(scores[i])
        fpr.append(fp / neg)
        tpr.append(tp / pos)
    return {"thresholds": thresholds, "fpr": fpr, "tpr": tpr}


def roc_auc(y_true: List[int], scores: List[float]) -> float:  # L3
    curve = roc_curve(y_true, scores)
    fpr, tpr = curve["fpr"], curve["tpr"]
    return sum((fpr[i] - fpr[i - 1]) * (tpr[i] + tpr[i - 1]) / 2 for i in range(1, len(fpr)))

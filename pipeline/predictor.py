"""Pure-Python Ridge Regression with expanding-window walk-forward out-of-sample validation."""

import math
from typing import Dict, List, Any, Tuple

from config import MIN_TRAIN_BARS


def run_walk_forward_prediction(
    bars: List[Dict[str, Any]],
    daily_sentiment: List[Dict[str, Any]],
    market_summary: Dict[str, Any],
    sentiment_summary: Dict[str, Any],
) -> Dict[str, Any]:
    """Train Ridge model strictly out-of-sample (expanding window) to predict n+1 return and price."""
    n = len(bars)
    if n < MIN_TRAIN_BARS + 5:
        raise RuntimeError(f"Need at least {MIN_TRAIN_BARS + 5} bars for OOS validation, got {n}")

    # Align sentiment series by index (bars and daily_sentiment share exact trading_dates)
    sent_by_date = {row["date_utc"]: row for row in daily_sentiment}

    # Build feature matrix X_t -> target y_t = log_return_{t+1}
    # Features at bar t only use information known up to market close of bar t (zero look-ahead)
    samples: List[Tuple[int, List[float], float]] = []
    mean_mentions = max(1.0, sum(r["mentions"] for r in daily_sentiment) / max(1, len(daily_sentiment)))

    for t in range(3, n - 1):
        b = bars[t]
        b_prev = bars[t - 1]
        s_t = sent_by_date.get(b["date_utc"], {})
        s_prev = sent_by_date.get(b_prev["date_utc"], {})

        feat = _extract_features(b, b_prev, s_t, s_prev, mean_mentions)
        target_next_ret = bars[t + 1]["log_return"]
        samples.append((t, feat, target_next_ret))

    # Expanding-window walk-forward validation
    # Start predicting out-of-sample after MIN_TRAIN_BARS - 3 samples
    start_oos_idx = max(12, len(samples) - 18)
    oos_records: List[Dict[str, Any]] = []
    y_true_list: List[float] = []
    y_pred_list: List[float] = []
    strategy_returns: List[float] = []
    benchmark_returns: List[float] = []

    for k in range(start_oos_idx, len(samples)):
        train_slice = samples[:k]
        X_train = [row[1] for row in train_slice]
        y_train = [row[2] for row in train_slice]

        t_idx, x_test, y_actual = samples[k]
        pred_ret = _fit_predict_ridge(X_train, y_train, x_test, alpha=4.5)
        # Shrink extreme tail forecasts softly using 2.5 * historical std
        hist_std = _std(y_train) or 0.015
        pred_ret = max(-2.5 * hist_std, min(2.5 * hist_std, pred_ret))

        base_close = bars[t_idx]["close"]
        actual_next_close = bars[t_idx + 1]["close"]
        pred_next_close = base_close * math.exp(pred_ret)

        hit = (pred_ret >= 0 and y_actual >= 0) or (pred_ret < 0 and y_actual < 0)
        # Simple OOS directional strategy (signed position scaled by conviction)
        pos_sign = 1.0 if pred_ret > 0.0008 else (-1.0 if pred_ret < -0.0008 else 0.0)
        strat_ret = pos_sign * y_actual

        y_true_list.append(y_actual)
        y_pred_list.append(pred_ret)
        strategy_returns.append(strat_ret)
        benchmark_returns.append(y_actual)

        oos_records.append(
            {
                "origin_date_utc": bars[t_idx]["date_utc"],
                "target_date_utc": bars[t_idx + 1]["date_utc"],
                "origin_close": round(base_close, 2),
                "predicted_close": round(pred_next_close, 2),
                "actual_close": round(actual_next_close, 2),
                "predicted_return_pct": round((math.exp(pred_ret) - 1.0) * 100.0, 2),
                "actual_return_pct": round((math.exp(y_actual) - 1.0) * 100.0, 2),
                "direction_hit": hit,
                "abs_error_pct": round(abs((pred_next_close - actual_next_close) / actual_next_close) * 100.0, 2),
            }
        )

    # Fit final model on ALL completed samples [0..n-2] to predict n+1 (tomorrow!)
    X_full = [row[1] for row in samples]
    y_full = [row[2] for row in samples]

    last_bar = bars[-1]
    prev_bar = bars[-2]
    s_last = sent_by_date.get(last_bar["date_utc"], {})
    s_prev_last = sent_by_date.get(prev_bar["date_utc"], {})
    x_now = _extract_features(last_bar, prev_bar, s_last, s_prev_last, mean_mentions)

    ridge_pred_ret = _fit_predict_ridge(X_full, y_full, x_now, alpha=4.5)
    # Blend Ridge statistical forecast (70%) with current composite multi-source sentiment tilt (30%)
    hist_std = _std(y_full) or 0.015
    sentiment_tilt = sentiment_summary["composite_sentiment"] * hist_std * 0.45
    blended_ret = 0.70 * ridge_pred_ret + 0.30 * sentiment_tilt
    blended_ret = max(-2.2 * hist_std, min(2.2 * hist_std, blended_ret))

    current_price = market_summary["current_price"]
    predicted_price_n1 = round(current_price * math.exp(blended_ret), 2)
    predicted_return_n1_pct = round((math.exp(blended_ret) - 1.0) * 100.0, 2)

    # Out-of-sample error statistics
    hits = sum(1 for r in oos_records if r["direction_hit"])
    hit_rate_pct = round((hits / len(oos_records)) * 100.0, 1) if oos_records else 50.0

    sq_errs = [(yt - yp) ** 2 for yt, yp in zip(y_true_list, y_pred_list)]
    abs_errs = [abs(yt - yp) for yt, yp in zip(y_true_list, y_pred_list)]
    rmse_pct = round(math.sqrt(sum(sq_errs) / len(sq_errs)) * 100.0, 2) if sq_errs else 1.5
    mae_pct = round((sum(abs_errs) / len(abs_errs)) * 100.0, 2) if abs_errs else 1.1
    ic = round(_pearson_corr(y_pred_list, y_true_list), 3)

    cum_strat = round((math.exp(sum(strategy_returns)) - 1.0) * 100.0, 2)
    cum_bh = round((math.exp(sum(benchmark_returns)) - 1.0) * 100.0, 2)
    strat_std = _std(strategy_returns)
    strat_mean = sum(strategy_returns) / len(strategy_returns) if strategy_returns else 0.0
    sharpe = round((strat_mean / strat_std) * math.sqrt(252.0), 2) if strat_std > 1e-6 else 0.0

    # Confidence interval using OOS RMSE
    band_mult = max(0.008, rmse_pct / 100.0)
    pred_low = round(predicted_price_n1 * (1.0 - band_mult), 2)
    pred_high = round(predicted_price_n1 * (1.0 + band_mult), 2)

    # Derive actionable trade direction, position, stop-loss, and target from S/R & sentiment + prediction
    position_plan = _build_position_plan(
        current_price=current_price,
        predicted_return_pct=predicted_return_n1_pct,
        composite_sentiment=sentiment_summary["composite_sentiment"],
        levels=market_summary["levels"],
        rsi14=market_summary["rsi14"],
        hit_rate_pct=hit_rate_pct,
    )

    return {
        "predicted_price_n1": predicted_price_n1,
        "predicted_return_n1_pct": predicted_return_n1_pct,
        "prediction_band_low": pred_low,
        "prediction_band_high": pred_high,
        "position_plan": position_plan,
        "validation": {
            "oos_window_bars": len(oos_records),
            "directional_accuracy_pct": hit_rate_pct,
            "rmse_pct": rmse_pct,
            "mae_pct": mae_pct,
            "information_coefficient": ic,
            "oos_strategy_return_pct": cum_strat,
            "buy_hold_return_pct": cum_bh,
            "oos_sharpe_ratio": sharpe,
            "recent_checks": oos_records[-6:][::-1],  # newest first
            "all_oos_records": oos_records,
        },
    }


def _extract_features(
    bar: Dict[str, Any],
    prev_bar: Dict[str, Any],
    s_cur: Dict[str, Any],
    s_prev: Dict[str, Any],
    mean_mentions: float,
) -> List[float]:
    close = bar["close"]
    ema20 = bar.get("ema20") or close
    ema5 = bar.get("ema5") or close
    dist_ema20 = (close - ema20) / ema20 if ema20 > 0 else 0.0
    ema_cross = (ema5 - ema20) / ema20 if ema20 > 0 else 0.0
    rsi_norm = (bar.get("rsi14", 50.0) - 50.0) / 25.0
    vol_ratio = min(3.0, bar.get("volume_ratio", 1.0)) - 1.0

    s1 = float(s_cur.get("s1_sentiment", 0.0))
    s2 = float(s_cur.get("s2_sentiment", 0.0))
    news_s = float(s_cur.get("news_sentiment", 0.0))
    sent_momentum = float(s_cur.get("social_sentiment", 0.0)) - float(s_prev.get("social_sentiment", 0.0))
    mention_vel = (float(s_cur.get("mentions", 0)) / mean_mentions) - 1.0

    return [
        bar.get("log_return", 0.0),
        prev_bar.get("log_return", 0.0),
        dist_ema20,
        ema_cross,
        rsi_norm,
        vol_ratio,
        s1,
        s2,
        news_s,
        sent_momentum,
        mention_vel,
    ]


def _fit_predict_ridge(
    X_train: List[List[float]],
    y_train: List[float],
    x_test: List[float],
    alpha: float = 4.5,
) -> float:
    """Standardize features on train slice only and solve (X^T X + alpha*I) w = X^T y."""
    m = len(X_train)
    d = len(X_train[0])

    means = [sum(row[j] for row in X_train) / m for j in range(d)]
    stds = []
    for j in range(d):
        var = sum((row[j] - means[j]) ** 2 for row in X_train) / max(1, m - 1)
        stds.append(math.sqrt(var) if var > 1e-10 else 1.0)

    Xs = [[(row[j] - means[j]) / stds[j] for j in range(d)] for row in X_train]
    x_test_s = [(x_test[j] - means[j]) / stds[j] for j in range(d)]

    y_mean = sum(y_train) / m
    yc = [y - y_mean for y in y_train]

    # Normal matrix A = X^T X + alpha * I, vector b = X^T yc
    A = [[0.0] * d for _ in range(d)]
    b = [0.0] * d
    for i in range(m):
        xi = Xs[i]
        yi = yc[i]
        for j in range(d):
            b[j] += xi[j] * yi
            for k in range(j, d):
                A[j][k] += xi[j] * xi[k]
    for j in range(d):
        A[j][j] += alpha
        for k in range(j):
            A[j][k] = A[k][j]

    weights = _solve_linear_system(A, b)
    pred = y_mean + sum(weights[j] * x_test_s[j] for j in range(d))
    return pred


def _solve_linear_system(A: List[List[float]], b: List[float]) -> List[float]:
    """Gaussian elimination with partial pivoting."""
    n = len(b)
    M = [row[:] + [b[i]] for i, row in enumerate(A)]
    for col in range(n):
        pivot_row = max(range(col, n), key=lambda r: abs(M[r][col]))
        M[col], M[pivot_row] = M[pivot_row], M[col]
        denom = M[col][col]
        if abs(denom) < 1e-12:
            continue
        for j in range(col, n + 1):
            M[col][j] /= denom
        for r in range(n):
            if r != col and abs(M[r][col]) > 1e-12:
                factor = M[r][col]
                for j in range(col, n + 1):
                    M[r][j] -= factor * M[col][j]
    return [M[i][n] for i in range(n)]


def _build_position_plan(
    current_price: float,
    predicted_return_pct: float,
    composite_sentiment: float,
    levels: Dict[str, float],
    rsi14: float,
    hit_rate_pct: float,
) -> Dict[str, Any]:
    score = 0.55 * (predicted_return_pct / 1.5) + 0.45 * composite_sentiment
    if score >= 0.16 and predicted_return_pct > 0.15:
        direction = "BULLISH"
        position = "LONG"
        stop_loss = levels["support_1"]
        target = levels["resistance_1"]
    elif score <= -0.16 and predicted_return_pct < -0.15:
        direction = "BEARISH"
        position = "SHORT"
        stop_loss = levels["resistance_1"]
        target = levels["support_1"]
    else:
        direction = "NEUTRAL"
        position = "FLAT"
        stop_loss = levels["support_1"]
        target = levels["resistance_1"]

    risk = abs(current_price - stop_loss)
    reward = abs(target - current_price)
    rr_ratio = round(reward / risk, 2) if risk > 0 else 1.0

    # Fractional Kelly sizing capped at 15% of book
    edge = max(0.0, (hit_rate_pct / 100.0) - 0.48)
    kelly_pct = round(min(15.0, max(2.0, edge * 80.0 * (1.0 + abs(composite_sentiment)))), 1) if position != "FLAT" else 0.0

    conviction = "HIGH" if abs(score) >= 0.42 else ("MEDIUM" if abs(score) >= 0.22 else "LOW")
    if rsi14 > 72 and position == "LONG":
        regime_note = "Overbought RSI (>72) — trail stop tightly"
    elif rsi14 < 28 and position == "SHORT":
        regime_note = "Oversold RSI (<28) — squeeze risk elevated"
    elif abs(composite_sentiment) > 0.35 and position != "FLAT":
        regime_note = "Multi-source sentiment aligned with Ridge forecast"
    else:
        regime_note = "Range-bound near daily pivot; monitor breakout"

    return {
        "direction": direction,
        "position": position,
        "conviction": conviction,
        "allocation_pct": kelly_pct,
        "entry_price": round(current_price, 2),
        "stop_loss": round(stop_loss, 2),
        "target_price": round(target, 2),
        "risk_reward": rr_ratio,
        "regime_note": regime_note,
    }


def _std(vals: List[float]) -> float:
    if len(vals) < 2:
        return 0.0
    m = sum(vals) / len(vals)
    return math.sqrt(sum((v - m) ** 2 for v in vals) / (len(vals) - 1))


def _pearson_corr(x: List[float], y: List[float]) -> float:
    if len(x) < 3 or len(x) != len(y):
        return 0.0
    mx = sum(x) / len(x)
    my = sum(y) / len(y)
    num = sum((a - mx) * (b - my) for a, b in zip(x, y))
    dx = math.sqrt(sum((a - mx) ** 2 for a in x))
    dy = math.sqrt(sum((b - my) ** 2 for b in y))
    if dx < 1e-12 or dy < 1e-12:
        return 0.0
    return num / (dx * dy)

"""Live OHLCV market data ingestion and technical/support-resistance feature engineering."""

import json
import math
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from typing import Dict, List, Any

from config import AssetConfig, OHLCV_RANGE


def fetch_ohlcv_bars(asset: AssetConfig, range_str: str = OHLCV_RANGE) -> Dict[str, Any]:
    """Fetch daily OHLCV bars from Yahoo Finance chart API and compute technical levels."""
    hosts = ["query2.finance.yahoo.com", "query1.finance.yahoo.com"]
    headers_list = [
        {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"},
        {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15"},
    ]
    payload = None
    last_err: Exception | None = None
    for attempt in range(4):
        host = hosts[attempt % len(hosts)]
        hdr = headers_list[attempt % len(headers_list)]
        url = f"https://{host}/v8/finance/chart/{asset.ticker}?range={range_str}&interval=1d"
        req = urllib.request.Request(url, headers=hdr)
        try:
            with urllib.request.urlopen(req, timeout=12) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
            break
        except urllib.error.HTTPError as exc:
            last_err = exc
            if exc.code == 429:
                time.sleep(0.8 * (attempt + 1))
                continue
            raise
        except Exception as exc:
            last_err = exc
            time.sleep(0.5)
    if payload is None:
        raise RuntimeError(f"Failed to fetch OHLCV for {asset.ticker}: {last_err}")
    time.sleep(0.25)

    result = payload["chart"]["result"][0]
    meta = result.get("meta", {})
    timestamps = result.get("timestamp", [])
    quote = result["indicators"]["quote"][0]

    bars: List[Dict[str, Any]] = []
    for i, ts in enumerate(timestamps):
        o = quote["open"][i]
        h = quote["high"][i]
        l = quote["low"][i]
        c = quote["close"][i]
        v = quote["volume"][i]
        if o is None or h is None or l is None or c is None:
            continue
        dt_utc = datetime.fromtimestamp(ts, tz=timezone.utc)
        bars.append(
            {
                "timestamp_utc": ts,
                "date_utc": dt_utc.strftime("%Y-%m-%d"),
                "open": round(float(o), 4),
                "high": round(float(h), 4),
                "low": round(float(l), 4),
                "close": round(float(c), 4),
                "volume": int(v or 0),
            }
        )

    if len(bars) < 15:
        raise RuntimeError(f"Insufficient OHLCV bars returned for {asset.ticker}: {len(bars)}")

    # Compute returns, EMAs, RSI(14), ATR(14), and Support/Resistance levels
    closes = [b["close"] for b in bars]
    highs = [b["high"] for b in bars]
    lows = [b["low"] for b in bars]
    volumes = [b["volume"] for b in bars]

    for i, b in enumerate(bars):
        if i == 0:
            b["log_return"] = 0.0
            b["return_pct"] = 0.0
        else:
            prev_c = bars[i - 1]["close"]
            b["log_return"] = math.log(b["close"] / prev_c) if prev_c > 0 else 0.0
            b["return_pct"] = ((b["close"] - prev_c) / prev_c * 100.0) if prev_c > 0 else 0.0

    # EMAs
    ema5 = _compute_ema(closes, 5)
    ema20 = _compute_ema(closes, 20)
    rsi14 = _compute_rsi(closes, 14)
    atr14 = _compute_atr(highs, lows, closes, 14)
    vol_ma20 = _compute_sma([float(v) for v in volumes], 20)

    for i, b in enumerate(bars):
        b["ema5"] = round(ema5[i], 4)
        b["ema20"] = round(ema20[i], 4)
        b["rsi14"] = round(rsi14[i], 2)
        b["atr14"] = round(atr14[i], 4)
        b["volume_ratio"] = round(b["volume"] / vol_ma20[i], 3) if vol_ma20[i] > 0 else 1.0

    # Classical Pivot + 20-Day Swing Support/Resistance on latest bar
    last = bars[-1]
    prev = bars[-2]
    pivot = (prev["high"] + prev["low"] + prev["close"]) / 3.0
    r1 = 2 * pivot - prev["low"]
    s1 = 2 * pivot - prev["high"]
    r2 = pivot + (prev["high"] - prev["low"])
    s2 = pivot - (prev["high"] - prev["low"])

    recent_20 = bars[-20:]
    swing_high_20 = max(b["high"] for b in recent_20)
    swing_low_20 = min(b["low"] for b in recent_20)

    # Blend pivot & swing levels for institutional support/resistance zones
    support_1 = round(min(s1, last["close"] - 0.85 * last["atr14"]), 2)
    support_2 = round(min(s2, swing_low_20), 2)
    resistance_1 = round(max(r1, last["close"] + 0.85 * last["atr14"]), 2)
    resistance_2 = round(max(r2, swing_high_20), 2)

    if support_2 >= support_1:
        support_2 = round(support_1 - last["atr14"], 2)
    if resistance_2 <= resistance_1:
        resistance_2 = round(resistance_1 + last["atr14"], 2)

    current_price = float(meta.get("regularMarketPrice") or last["close"])
    prev_close = prev["close"]
    daily_change_pct = ((current_price - prev_close) / prev_close * 100.0) if prev_close > 0 else 0.0

    return {
        "ticker": asset.ticker,
        "currency": meta.get("currency", asset.currency),
        "current_price": round(current_price, 2),
        "prev_close": round(prev_close, 2),
        "daily_change_pct": round(daily_change_pct, 2),
        "rsi14": last["rsi14"],
        "atr14": round(last["atr14"], 2),
        "ema5": round(last["ema5"], 2),
        "ema20": round(last["ema20"], 2),
        "volume_ratio": last["volume_ratio"],
        "levels": {
            "pivot": round(pivot, 2),
            "support_1": support_1,
            "support_2": support_2,
            "resistance_1": resistance_1,
            "resistance_2": resistance_2,
            "swing_high_20d": round(swing_high_20, 2),
            "swing_low_20d": round(swing_low_20, 2),
        },
        "bars": bars,
    }


def _compute_sma(values: List[float], period: int) -> List[float]:
    out: List[float] = []
    for i in range(len(values)):
        start = max(0, i - period + 1)
        window = values[start : i + 1]
        out.append(sum(window) / len(window))
    return out


def _compute_ema(values: List[float], period: int) -> List[float]:
    k = 2.0 / (period + 1.0)
    out = [values[0]]
    for val in values[1:]:
        out.append(val * k + out[-1] * (1.0 - k))
    return out


def _compute_rsi(closes: List[float], period: int = 14) -> List[float]:
    rsis = [50.0] * len(closes)
    if len(closes) <= period:
        return rsis
    gains: List[float] = []
    losses: List[float] = []
    for i in range(1, len(closes)):
        diff = closes[i] - closes[i - 1]
        gains.append(max(diff, 0.0))
        losses.append(max(-diff, 0.0))
    avg_gain = sum(gains[:period]) / period
    avg_loss = sum(losses[:period]) / period
    for i in range(period, len(closes)):
        if i > period:
            avg_gain = (avg_gain * (period - 1) + gains[i - 1]) / period
            avg_loss = (avg_loss * (period - 1) + losses[i - 1]) / period
        if avg_loss == 0:
            rsis[i] = 100.0 if avg_gain > 0 else 50.0
        else:
            rs = avg_gain / avg_loss
            rsis[i] = 100.0 - (100.0 / (1.0 + rs))
    return rsis


def _compute_atr(highs: List[float], lows: List[float], closes: List[float], period: int = 14) -> List[float]:
    trs = [highs[0] - lows[0]]
    for i in range(1, len(closes)):
        tr = max(
            highs[i] - lows[i],
            abs(highs[i] - closes[i - 1]),
            abs(lows[i] - closes[i - 1]),
        )
        trs.append(tr)
    return _compute_sma(trs, period)

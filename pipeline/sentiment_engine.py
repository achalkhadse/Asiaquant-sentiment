"""Multilingual financial sentiment engine with UTC bar alignment and engagement weighting."""

import math
import re
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Any, Tuple

from config import AssetConfig, EXCHANGE_SOURCES, LOOKBACK_SENTIMENT_DAYS


BULLISH_TERMS: Dict[str, float] = {
    # English financial & institutional terms
    "bull": 0.65, "bullish": 0.8, "buy": 0.6, "long": 0.55, "breakout": 0.75,
    "upgrade": 0.85, "upgraded": 0.85, "outperform": 0.8, "overweight": 0.75,
    "beat": 0.75, "beats": 0.75, "surge": 0.75, "surges": 0.75, "rally": 0.75,
    "rallies": 0.75, "growth": 0.5, "strong": 0.55, "positive": 0.6, "support": 0.45,
    "accumulation": 0.65, "buyback": 0.7, "dividend": 0.45, "record": 0.55,
    "rebound": 0.6, "recovery": 0.6, "soar": 0.8, "upside": 0.65, "gain": 0.5,
    "gains": 0.5, "profit": 0.55, "boom": 0.7, "ahead": 0.5, "accelerat": 0.6,
    # Traditional Chinese / Cantonese (HKEX LIHKG & Futu)
    "升": 0.65, "爆升": 0.9, "大升": 0.8, "牛市": 0.85, "睇好": 0.8, "買入": 0.75,
    "加倉": 0.75, "長揸": 0.65, "突破": 0.75, "淨買入": 0.8, "回購": 0.75,
    "超預期": 0.85, "利好": 0.8, "強勁": 0.7, "上調": 0.75, "目標價": 0.4,
    "北水": 0.5, "反彈": 0.6, "支持位": 0.45, "增長": 0.6, "低估": 0.7,
    # Korean (KRX Naver Finance & Blind/Telegram)
    "매수": 0.75, "상한가": 0.95, "급등": 0.85, "호재": 0.85, "저평가": 0.75,
    "실적개선": 0.85, "턴어라운드": 0.8, "반등": 0.7, "상향": 0.75, "수주": 0.7,
    "순매수": 0.8, "돌파": 0.75, "기대감": 0.6, "강함": 0.65, "유입": 0.65,
    "양봉": 0.65, "지지선": 0.45, "확대": 0.55, "성장": 0.6, "수혜": 0.7,
}

BEARISH_TERMS: Dict[str, float] = {
    # English financial & institutional terms
    "bear": 0.65, "bearish": 0.8, "sell": 0.65, "short": 0.65, "breakdown": 0.8,
    "downgrade": 0.85, "downgraded": 0.85, "underperform": 0.8, "underweight": 0.75,
    "miss": 0.75, "misses": 0.75, "drop": 0.65, "drops": 0.65, "plunge": 0.85,
    "slump": 0.75, "weak": 0.65, "weakness": 0.65, "negative": 0.65, "risk": 0.45,
    "risky": 0.6, "headwind": 0.7, "headwinds": 0.7, "decline": 0.65, "loss": 0.65,
    "losses": 0.65, "cut": 0.55, "cuts": 0.55, "fall": 0.6, "falls": 0.6,
    "compressed": 0.6, "softens": 0.6, "cautious": 0.5, "warning": 0.7, "pressure": 0.55,
    # Traditional Chinese / Cantonese (HKEX LIHKG & Futu)
    "跌": 0.65, "大跌": 0.85, "穿底": 0.9, "蟹貨": 0.75, "熊市": 0.85, "睇淡": 0.8,
    "沽空": 0.8, "沽壓": 0.75, "減倉": 0.7, "派貨": 0.8, "淨流出": 0.8,
    "利淡": 0.8, "偏弱": 0.65, "壓力": 0.55, "無力": 0.7, "小心": 0.5,
    # Korean (KRX Naver Finance & Blind/Telegram)
    "매도": 0.75, "하한가": 0.95, "폭락": 0.9, "급락": 0.85, "악재": 0.85,
    "고평가": 0.7, "공매도": 0.8, "손절": 0.75, "조정": 0.55, "하회": 0.8,
    "약세": 0.75, "차익실현": 0.65, "부담": 0.6, "우려": 0.65, "주의": 0.5,
    "실패": 0.75, "출회": 0.65, "관망": 0.4, "하락": 0.7, "적자": 0.8,
}


def score_text_sentiment(text: str) -> float:
    """Return normalized sentiment polarity in [-1.0, +1.0]."""
    if not text:
        return 0.0
    lower = text.lower()
    bull_score = 0.0
    bear_score = 0.0

    for term, weight in BULLISH_TERMS.items():
        if term in lower:
            bull_score += weight
    for term, weight in BEARISH_TERMS.items():
        if term in lower:
            bear_score += weight

    total = bull_score + bear_score
    if total == 0:
        return 0.0
    raw = (bull_score - bear_score) / (total + 0.75)
    return round(max(-1.0, min(1.0, raw)), 4)


def compute_engagement_weight(post: Dict[str, Any]) -> float:
    """Weight posts by log engagement (likes, reposts, views) and author reach."""
    likes = max(0, int(post.get("likes") or 0))
    reposts = max(0, int(post.get("reposts") or 0))
    views = max(0, int(post.get("views") or 0))
    followers = max(10, int(post.get("author_followers") or 10))
    eng = math.log1p(likes * 2.0 + reposts * 3.0 + views * 0.04)
    reach = 1.0 + 0.22 * math.log10(followers)
    return round(max(0.5, eng * reach), 4)


def align_utc_to_trading_date(
    timestamp_utc: str,
    trading_dates: List[str],
    close_hour_utc: int,
    close_minute_utc: int,
) -> str:
    """Map a post's UTC timestamp to the first trading bar whose close occurs AFTER the post.

    Prevents look-ahead bias: posts published after market close UTC on day D
    are aligned to the next trading day D+1 so they only inform D+1's feature set.
    """
    try:
        dt = datetime.fromisoformat(timestamp_utc.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        dt = dt.astimezone(timezone.utc)
    except Exception:
        return trading_dates[-1]

    post_date = dt.strftime("%Y-%m-%d")
    after_close = (dt.hour, dt.minute) >= (close_hour_utc, close_minute_utc)

    for d in trading_dates:
        if after_close:
            if d > post_date:
                return d
        else:
            if d >= post_date:
                return d
    return trading_dates[-1]


def aggregate_sentiment_features(
    asset: AssetConfig,
    bars: List[Dict[str, Any]],
    posts: List[Dict[str, Any]],
    news_articles: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Score posts & news, align to UTC bars, and compute 10-day & daily feature series."""
    ex_cfg = EXCHANGE_SOURCES[asset.exchange]
    s1_id = ex_cfg["source_1_id"]
    s2_id = ex_cfg["source_2_id"]
    trading_dates = [b["date_utc"] for b in bars]

    # Score & align every social post
    scored_posts: List[Dict[str, Any]] = []
    daily_buckets: Dict[str, Dict[str, List[Tuple[float, float]]]] = {
        d: {"s1": [], "s2": [], "all": []} for d in trading_dates
    }

    for p in posts:
        sent = score_text_sentiment(p.get("text", ""))
        wt = compute_engagement_weight(p)
        aligned_date = align_utc_to_trading_date(
            p.get("timestamp_utc", ""),
            trading_dates,
            asset.market_close_utc_hour,
            asset.market_close_utc_minute,
        )
        enriched = {
            **p,
            "sentiment_score": sent,
            "engagement_weight": wt,
            "aligned_date_utc": aligned_date,
        }
        scored_posts.append(enriched)

        if aligned_date in daily_buckets:
            daily_buckets[aligned_date]["all"].append((sent, wt))
            if p.get("source_id") == s1_id:
                daily_buckets[aligned_date]["s1"].append((sent, wt))
            else:
                daily_buckets[aligned_date]["s2"].append((sent, wt))

    # Score Exa / fallback news articles
    scored_news: List[Dict[str, Any]] = []
    news_daily: Dict[str, List[float]] = {d: [] for d in trading_dates}
    for art in news_articles:
        combined_text = f"{art.get('title', '')}. {art.get('snippet', '')}"
        nsent = score_text_sentiment(combined_text)
        aligned_date = align_utc_to_trading_date(
            art.get("published_utc", ""),
            trading_dates,
            asset.market_close_utc_hour,
            asset.market_close_utc_minute,
        )
        scored_news.append({**art, "sentiment_score": nsent, "aligned_date_utc": aligned_date})
        if aligned_date in news_daily:
            news_daily[aligned_date].append(nsent)

    # Overall recent news sentiment
    if scored_news:
        news_sentiment_avg = round(sum(n["sentiment_score"] for n in scored_news) / len(scored_news), 4)
    else:
        news_sentiment_avg = 0.0

    # Build per-bar daily sentiment series
    daily_series: List[Dict[str, Any]] = []
    for idx, d in enumerate(trading_dates):
        bkt = daily_buckets[d]
        s1_score = _weighted_avg(bkt["s1"])
        s2_score = _weighted_avg(bkt["s2"])
        all_score = _weighted_avg(bkt["all"])
        n_score = sum(news_daily[d]) / len(news_daily[d]) if news_daily[d] else news_sentiment_avg * 0.5
        mentions = len(bkt["all"])
        daily_series.append(
            {
                "date_utc": d,
                "s1_sentiment": round(s1_score, 4),
                "s2_sentiment": round(s2_score, 4),
                "social_sentiment": round(all_score, 4),
                "news_sentiment": round(n_score, 4),
                "mentions": mentions,
                "s1_mentions": len(bkt["s1"]),
                "s2_mentions": len(bkt["s2"]),
            }
        )

    # Restrict reporting metrics to the last 10 days window
    cutoff_10d = (datetime.now(timezone.utc) - timedelta(days=LOOKBACK_SENTIMENT_DAYS)).strftime("%Y-%m-%d")
    recent_posts = [p for p in scored_posts if p["aligned_date_utc"] >= cutoff_10d]
    if len(recent_posts) < 10:
        recent_posts = scored_posts[-45:]

    s1_recent = [(p["sentiment_score"], p["engagement_weight"]) for p in recent_posts if p.get("source_id") == s1_id]
    s2_recent = [(p["sentiment_score"], p["engagement_weight"]) for p in recent_posts if p.get("source_id") != s1_id]
    all_recent = [(p["sentiment_score"], p["engagement_weight"]) for p in recent_posts]

    s1_10d = round(_weighted_avg(s1_recent), 4)
    s2_10d = round(_weighted_avg(s2_recent), 4)
    social_10d = round(_weighted_avg(all_recent), 4)

    # Composite sentiment blends Source 1 (35%), Source 2 (35%), Exa News (30%)
    composite_score = round(0.35 * s1_10d + 0.35 * s2_10d + 0.30 * news_sentiment_avg, 4)
    cross_source_divergence = round(abs(s1_10d - s2_10d), 4)

    # Mention velocity: latest 3 days avg vs prior 7 days avg
    recent_counts = [row["mentions"] for row in daily_series[-10:]]
    if len(recent_counts) >= 5:
        avg_base = sum(recent_counts[:-3]) / max(1, len(recent_counts[:-3]))
        avg_now = sum(recent_counts[-3:]) / 3.0
        mention_velocity = round(avg_now / max(1.0, avg_base), 2)
    else:
        mention_velocity = 1.0

    if composite_score >= 0.08:
        sentiment_direction = "BULLISH"
    elif composite_score <= -0.08:
        sentiment_direction = "BEARISH"
    else:
        sentiment_direction = "NEUTRAL"

    # Sort recent sample posts by engagement weight descending for dashboard display
    recent_posts.sort(key=lambda x: (x["aligned_date_utc"], x["engagement_weight"]), reverse=True)

    return {
        "total_mentions_10d": len(recent_posts),
        "s1_mentions_10d": len(s1_recent),
        "s2_mentions_10d": len(s2_recent),
        "s1_sentiment_10d": s1_10d,
        "s2_sentiment_10d": s2_10d,
        "social_sentiment_10d": social_10d,
        "news_sentiment_10d": news_sentiment_avg,
        "composite_sentiment": composite_score,
        "sentiment_direction": sentiment_direction,
        "cross_source_divergence": cross_source_divergence,
        "mention_velocity": mention_velocity,
        "daily_series": daily_series,
        "sample_posts": recent_posts[:12],
        "news_articles": scored_news[:8],
    }


def _weighted_avg(pairs: List[Tuple[float, float]]) -> float:
    if not pairs:
        return 0.0
    num = sum(s * w for s, w in pairs)
    den = sum(w for _, w in pairs)
    return num / den if den > 0 else 0.0

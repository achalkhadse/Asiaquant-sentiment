"""Exa.com neural news retrieval and Yahoo/Google News RSS fallback for equity sentiment."""

import email.utils
import json
import os
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Any, Tuple

from config import AssetConfig, LOOKBACK_SENTIMENT_DAYS


def fetch_asset_news(asset: AssetConfig) -> Tuple[List[Dict[str, Any]], str]:
    """Fetch recent (last 10 days) relevant news articles using Exa.com, with live RSS fallback."""
    exa_key = os.environ.get("EXA_API_KEY", "").strip()
    if exa_key:
        exa_articles = _fetch_via_exa(asset, exa_key)
        if exa_articles:
            return exa_articles, "exa_live"

    # Live fallback: Yahoo Finance search news JSON + Google News RSS
    articles: List[Dict[str, Any]] = []
    articles.extend(_fetch_yahoo_news(asset))
    if len(articles) < 5:
        articles.extend(_fetch_google_news_rss(asset))

    # Deduplicate by title prefix
    seen = set()
    deduped: List[Dict[str, Any]] = []
    for art in articles:
        key = art["title"].lower()[:48]
        if key not in seen:
            seen.add(key)
            deduped.append(art)

    deduped.sort(key=lambda x: x["published_utc"], reverse=True)
    return deduped[:10], "live_yahoo_google_rss (set EXA_API_KEY for Exa neural search)"


def _fetch_via_exa(asset: AssetConfig, api_key: str) -> List[Dict[str, Any]]:
    """Call Exa.com /search API for neural financial news over the last 10 days."""
    start_date = (datetime.now(timezone.utc) - timedelta(days=LOOKBACK_SENTIMENT_DAYS)).strftime("%Y-%m-%dT%H:%M:%SZ")
    query = f"{asset.name} {asset.ticker} stock earnings guidance outlook {asset.exchange}"
    payload = {
        "query": query,
        "type": "neural",
        "useAutoprompt": True,
        "numResults": 8,
        "startPublishedDate": start_date,
        "contents": {"text": {"maxCharacters": 600}, "highlights": True},
    }
    req = urllib.request.Request(
        "https://api.exa.ai/search",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-api-key": api_key,
            "User-Agent": "AsiaQuant-ExaClient/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        out: List[Dict[str, Any]] = []
        for idx, r in enumerate(data.get("results", [])):
            pub = r.get("publishedDate") or datetime.now(timezone.utc).isoformat()
            highlights = r.get("highlights") or []
            snippet = " ".join(highlights) if highlights else str(r.get("text") or "")
            out.append(
                {
                    "id": f"exa_{asset.short_code}_{idx}",
                    "title": str(r.get("title") or "Market Update").strip(),
                    "publisher": urllib.parse.urlparse(r.get("url", "")).netloc or "Exa Neural News",
                    "published_utc": _normalize_utc(pub),
                    "url": str(r.get("url") or ""),
                    "snippet": snippet[:320].strip(),
                    "provider": "exa.com",
                }
            )
        return out
    except Exception:
        return []


def _fetch_yahoo_news(asset: AssetConfig) -> List[Dict[str, Any]]:
    url = f"https://query2.finance.yahoo.com/v1/finance/search?q={urllib.parse.quote(asset.ticker)}&newsCount=8"
    out: List[Dict[str, Any]] = []
    cutoff = datetime.now(timezone.utc) - timedelta(days=LOOKBACK_SENTIMENT_DAYS)
    try:
        req = urllib.request.Request(
            url,
            headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"},
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        for idx, item in enumerate(data.get("news", [])):
            ts = int(item.get("providerPublishTime") or 0)
            dt = datetime.fromtimestamp(ts, tz=timezone.utc) if ts > 0 else datetime.now(timezone.utc)
            if dt < cutoff:
                continue
            out.append(
                {
                    "id": f"yf_news_{asset.short_code}_{idx}",
                    "title": str(item.get("title") or "").strip(),
                    "publisher": str(item.get("publisher") or "Yahoo Finance"),
                    "published_utc": dt.isoformat(),
                    "url": str(item.get("link") or ""),
                    "snippet": str(item.get("title") or "").strip(),
                    "provider": "yahoo_finance_news",
                }
            )
    except Exception:
        pass
    return out


def _fetch_google_news_rss(asset: AssetConfig) -> List[Dict[str, Any]]:
    q = urllib.parse.quote(f"{asset.name} {asset.ticker} stock when:10d")
    url = f"https://news.google.com/rss/search?q={q}&hl=en-US&gl=US&ceid=US:en"
    out: List[Dict[str, Any]] = []
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=8) as resp:
            xml_bytes = resp.read()
        root = ET.fromstring(xml_bytes)
        for idx, item in enumerate(root.findall("./channel/item")[:8]):
            title = (item.findtext("title") or "").strip()
            link = (item.findtext("link") or "").strip()
            pub_date = (item.findtext("pubDate") or "").strip()
            source_el = item.find("source")
            publisher = source_el.text.strip() if source_el is not None and source_el.text else "Google News"
            # Strip trailing " - Publisher" from Google News titles
            title = re.sub(r"\s+-\s+[^-]+$", "", title).strip()
            try:
                dt = email.utils.parsedate_to_datetime(pub_date).astimezone(timezone.utc)
            except Exception:
                dt = datetime.now(timezone.utc)
            out.append(
                {
                    "id": f"gnews_{asset.short_code}_{idx}",
                    "title": title,
                    "publisher": publisher,
                    "published_utc": dt.isoformat(),
                    "url": link,
                    "snippet": title,
                    "provider": "google_news_rss",
                }
            )
    except Exception:
        pass
    return out


def _normalize_utc(raw: str) -> str:
    try:
        s = raw.replace("Z", "+00:00")
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat()
    except Exception:
        return datetime.now(timezone.utc).isoformat()

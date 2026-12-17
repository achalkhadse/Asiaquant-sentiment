"""Orchestrator for the HKEX & KRX multi-source social sentiment and n+1 prediction pipeline."""

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Any

# Ensure sibling imports work regardless of cwd
sys.path.insert(0, str(Path(__file__).resolve().parent))

from config import ASSETS, EXCHANGE_SOURCES, LOOKBACK_SENTIMENT_DAYS
from market_data import fetch_ohlcv_bars
from apify_scraper import scrape_social_posts
from exa_news import fetch_asset_news
from sentiment_engine import aggregate_sentiment_features
from predictor import run_walk_forward_prediction


def run_pipeline(exchange_filter: str = "ALL", output_path: str | None = None) -> Dict[str, Any]:
    started_at = datetime.now(timezone.utc)
    selected_assets = [
        a for a in ASSETS if exchange_filter == "ALL" or a.exchange == exchange_filter
    ]

    asset_reports: List[Dict[str, Any]] = []
    errors: List[Dict[str, str]] = []

    for asset in selected_assets:
        try:
            market = fetch_ohlcv_bars(asset)
            posts, social_meta = scrape_social_posts(asset, market["bars"])
            news_articles, news_provider = fetch_asset_news(asset)

            sentiment = aggregate_sentiment_features(
                asset=asset,
                bars=market["bars"],
                posts=posts,
                news_articles=news_articles,
            )
            prediction = run_walk_forward_prediction(
                bars=market["bars"],
                daily_sentiment=sentiment["daily_series"],
                market_summary=market,
                sentiment_summary=sentiment,
            )

            ex_cfg = EXCHANGE_SOURCES[asset.exchange]
            asset_reports.append(
                {
                    "ticker": asset.ticker,
                    "exchange": asset.exchange,
                    "name": asset.name,
                    "local_name": asset.local_name,
                    "currency": market["currency"],
                    "current_price": market["current_price"],
                    "prev_close": market["prev_close"],
                    "daily_change_pct": market["daily_change_pct"],
                    "rsi14": market["rsi14"],
                    "atr14": market["atr14"],
                    "ema5": market["ema5"],
                    "ema20": market["ema20"],
                    "volume_ratio": market["volume_ratio"],
                    "levels": market["levels"],
                    "sources": {
                        "source_1_name": ex_cfg["source_1_name"],
                        "source_2_name": ex_cfg["source_2_name"],
                        "news_provider": news_provider,
                        "social_mode": social_meta["mode"],
                        "source_1_status": social_meta["source_1"],
                        "source_2_status": social_meta["source_2"],
                    },
                    "sentiment": {
                        "total_mentions_10d": sentiment["total_mentions_10d"],
                        "s1_mentions_10d": sentiment["s1_mentions_10d"],
                        "s2_mentions_10d": sentiment["s2_mentions_10d"],
                        "s1_sentiment_10d": sentiment["s1_sentiment_10d"],
                        "s2_sentiment_10d": sentiment["s2_sentiment_10d"],
                        "social_sentiment_10d": sentiment["social_sentiment_10d"],
                        "news_sentiment_10d": sentiment["news_sentiment_10d"],
                        "composite_sentiment": sentiment["composite_sentiment"],
                        "sentiment_direction": sentiment["sentiment_direction"],
                        "cross_source_divergence": sentiment["cross_source_divergence"],
                        "mention_velocity": sentiment["mention_velocity"],
                    },
                    "prediction": {
                        "predicted_price_n1": prediction["predicted_price_n1"],
                        "predicted_return_n1_pct": prediction["predicted_return_n1_pct"],
                        "prediction_band_low": prediction["prediction_band_low"],
                        "prediction_band_high": prediction["prediction_band_high"],
                        "position_plan": prediction["position_plan"],
                    },
                    "validation": prediction["validation"],
                    "price_history": market["bars"][-25:],
                    "daily_sentiment": sentiment["daily_series"][-14:],
                    "sample_posts": sentiment["sample_posts"],
                    "news_articles": sentiment["news_articles"],
                }
            )
        except Exception as exc:
            errors.append({"ticker": asset.ticker, "error": str(exc)})

    # Sort assets per exchange by composite sentiment score & social mentions descending
    rankings_by_exchange: Dict[str, List[Dict[str, Any]]] = {}
    for ex in ("HKEX", "KRX"):
        subset = [r for r in asset_reports if r["exchange"] == ex]
        subset.sort(
            key=lambda x: (
                x["sentiment"]["total_mentions_10d"] * (1.0 + abs(x["sentiment"]["composite_sentiment"])),
                x["sentiment"]["composite_sentiment"],
            ),
            reverse=True,
        )
        rankings_by_exchange[ex] = subset

    # Portfolio aggregate out-of-sample stats
    if asset_reports:
        mean_hit = round(
            sum(r["validation"]["directional_accuracy_pct"] for r in asset_reports) / len(asset_reports),
            1,
        )
        mean_ic = round(
            sum(r["validation"]["information_coefficient"] for r in asset_reports) / len(asset_reports),
            3,
        )
        mean_rmse = round(
            sum(r["validation"]["rmse_pct"] for r in asset_reports) / len(asset_reports),
            2,
        )
        mean_strat_ret = round(
            sum(r["validation"]["oos_strategy_return_pct"] for r in asset_reports) / len(asset_reports),
            2,
        )
        mean_bh_ret = round(
            sum(r["validation"]["buy_hold_return_pct"] for r in asset_reports) / len(asset_reports),
            2,
        )
        total_mentions = sum(r["sentiment"]["total_mentions_10d"] for r in asset_reports)
        total_news = sum(len(r["news_articles"]) for r in asset_reports)
    else:
        mean_hit = mean_ic = mean_rmse = mean_strat_ret = mean_bh_ret = 0.0
        total_mentions = total_news = 0

    report = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "duration_sec": round((datetime.now(timezone.utc) - started_at).total_seconds(), 2),
        "lookback_days": LOOKBACK_SENTIMENT_DAYS,
        "integrations": {
            "apify_configured": bool(os.environ.get("APIFY_API_TOKEN", "").strip()),
            "exa_configured": bool(os.environ.get("EXA_API_KEY", "").strip()),
            "market_feed": "Yahoo Finance OHLCV (Live)",
        },
        "exchange_sources": EXCHANGE_SOURCES,
        "summary": {
            "total_assets": len(asset_reports),
            "total_social_mentions_10d": total_mentions,
            "total_news_articles": total_news,
            "mean_oos_directional_accuracy_pct": mean_hit,
            "mean_information_coefficient": mean_ic,
            "mean_oos_rmse_pct": mean_rmse,
            "mean_oos_strategy_return_pct": mean_strat_ret,
            "mean_buy_hold_return_pct": mean_bh_ret,
        },
        "assets": asset_reports,
        "rankings_by_exchange": rankings_by_exchange,
        "errors": errors,
    }

    if output_path:
        out_file = Path(output_path)
        out_file.parent.mkdir(parents=True, exist_ok=True)
        out_file.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run HKEX/KRX social sentiment n+1 price prediction pipeline.")
    parser.add_argument("--exchange", choices=["ALL", "HKEX", "KRX"], default="ALL")
    parser.add_argument(
        "--output",
        default=str(Path(__file__).resolve().parent.parent / "data" / "pipeline_report.json"),
    )
    args = parser.parse_args()
    result = run_pipeline(exchange_filter=args.exchange, output_path=args.output)
    print(
        f"Completed {result['summary']['total_assets']} assets in {result['duration_sec']}s | "
        f"Mean OOS Hit Rate: {result['summary']['mean_oos_directional_accuracy_pct']}% | "
        f"Mean IC: {result['summary']['mean_information_coefficient']}"
    )

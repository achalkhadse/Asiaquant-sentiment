"""Configuration for the HKEX & KRX social sentiment and n+1 price prediction pipeline."""

from dataclasses import dataclass, field
from typing import List, Dict


@dataclass
class AssetConfig:
    ticker: str
    exchange: str
    name: str
    local_name: str
    currency: str
    short_code: str
    cashtags: List[str]
    keywords: List[str]
    telegram_channel: str
    market_close_utc_hour: int
    market_close_utc_minute: int


EXCHANGE_SOURCES: Dict[str, Dict[str, str]] = {
    "HKEX": {
        "source_1_id": "lihkg",
        "source_1_name": "LIHKG Finance",
        "source_1_apify_actor": "apify~cheerio-scraper",
        "source_2_id": "futu",
        "source_2_name": "Futu / Moomoo Community",
        "source_2_apify_actor": "apify~web-scraper",
        "fallback_supplement": "AAStocks & Telegram HK",
        "timezone": "Asia/Hong_Kong (UTC+8)",
        "close_utc": "08:08 UTC",
    },
    "KRX": {
        "source_1_id": "naver",
        "source_1_name": "Naver Finance (종목토론실)",
        "source_1_apify_actor": "apify~cheerio-scraper",
        "source_2_id": "blind",
        "source_2_name": "Blind & Telegram KR",
        "source_2_apify_actor": "apify~web-scraper",
        "fallback_supplement": "Naver Direct & Telegram KR",
        "timezone": "Asia/Seoul (UTC+9)",
        "close_utc": "06:30 UTC",
    },
}


ASSETS: List[AssetConfig] = [
    # --- HKEX (5 Assets) ---
    AssetConfig(
        ticker="0700.HK",
        exchange="HKEX",
        name="Tencent Holdings",
        local_name="騰訊控股",
        currency="HKD",
        short_code="00700",
        cashtags=["$0700.HK", "$TCEHY", "0700.HK", "700"],
        keywords=["Tencent", "騰訊", "騰訊控股", "0700"],
        telegram_channel="hkstock_news",
        market_close_utc_hour=8,
        market_close_utc_minute=8,
    ),
    AssetConfig(
        ticker="9988.HK",
        exchange="HKEX",
        name="Alibaba Group",
        local_name="阿里巴巴",
        currency="HKD",
        short_code="09988",
        cashtags=["$9988.HK", "$BABA", "9988.HK", "9988"],
        keywords=["Alibaba", "阿里巴巴", "阿里", "9988"],
        telegram_channel="hkstock_news",
        market_close_utc_hour=8,
        market_close_utc_minute=8,
    ),
    AssetConfig(
        ticker="3690.HK",
        exchange="HKEX",
        name="Meituan",
        local_name="美團",
        currency="HKD",
        short_code="03690",
        cashtags=["$3690.HK", "3690.HK", "3690"],
        keywords=["Meituan", "美團", "3690"],
        telegram_channel="hkstock_news",
        market_close_utc_hour=8,
        market_close_utc_minute=8,
    ),
    AssetConfig(
        ticker="1810.HK",
        exchange="HKEX",
        name="Xiaomi Corp",
        local_name="小米集團",
        currency="HKD",
        short_code="01810",
        cashtags=["$1810.HK", "1810.HK", "1810"],
        keywords=["Xiaomi", "小米", "小米汽車", "1810"],
        telegram_channel="hkstock_news",
        market_close_utc_hour=8,
        market_close_utc_minute=8,
    ),
    AssetConfig(
        ticker="1211.HK",
        exchange="HKEX",
        name="BYD Company",
        local_name="比亞迪股份",
        currency="HKD",
        short_code="01211",
        cashtags=["$1211.HK", "$BYDDY", "1211.HK", "1211"],
        keywords=["BYD", "比亞迪", "比亞迪股份", "1211"],
        telegram_channel="hkstock_news",
        market_close_utc_hour=8,
        market_close_utc_minute=8,
    ),
    # --- KRX (5 Assets) ---
    AssetConfig(
        ticker="005930.KS",
        exchange="KRX",
        name="Samsung Electronics",
        local_name="삼성전자",
        currency="KRW",
        short_code="005930",
        cashtags=["$005930", "005930.KS", "005930"],
        keywords=["Samsung Electronics", "삼성전자", "삼전", "HBM"],
        telegram_channel="krx_market_info",
        market_close_utc_hour=6,
        market_close_utc_minute=30,
    ),
    AssetConfig(
        ticker="000660.KS",
        exchange="KRX",
        name="SK Hynix",
        local_name="SK하이닉스",
        currency="KRW",
        short_code="000660",
        cashtags=["$000660", "000660.KS", "000660"],
        keywords=["SK Hynix", "SK하이닉스", "하이닉스", "HBM3E"],
        telegram_channel="krx_market_info",
        market_close_utc_hour=6,
        market_close_utc_minute=30,
    ),
    AssetConfig(
        ticker="035420.KS",
        exchange="KRX",
        name="NAVER Corp",
        local_name="네이버",
        currency="KRW",
        short_code="035420",
        cashtags=["$035420", "035420.KS", "035420"],
        keywords=["NAVER", "네이버", "035420"],
        telegram_channel="krx_market_info",
        market_close_utc_hour=6,
        market_close_utc_minute=30,
    ),
    AssetConfig(
        ticker="035720.KS",
        exchange="KRX",
        name="Kakao Corp",
        local_name="카카오",
        currency="KRW",
        short_code="035720",
        cashtags=["$035720", "035720.KS", "035720"],
        keywords=["Kakao", "카카오", "035720"],
        telegram_channel="krx_market_info",
        market_close_utc_hour=6,
        market_close_utc_minute=30,
    ),
    AssetConfig(
        ticker="005380.KS",
        exchange="KRX",
        name="Hyundai Motor",
        local_name="현대차",
        currency="KRW",
        short_code="005380",
        cashtags=["$005380", "005380.KS", "005380"],
        keywords=["Hyundai Motor", "현대차", "현대자동차", "005380"],
        telegram_channel="krx_market_info",
        market_close_utc_hour=6,
        market_close_utc_minute=30,
    ),
]

LOOKBACK_SENTIMENT_DAYS = 10
OHLCV_RANGE = "3mo"
MIN_TRAIN_BARS = 22

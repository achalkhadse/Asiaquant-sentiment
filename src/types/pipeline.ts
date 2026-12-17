export type ExchangeCode = "HKEX" | "KRX";
export type SentimentDirection = "BULLISH" | "BEARISH" | "NEUTRAL";
export type SignalPosition = "LONG" | "SHORT" | "FLAT";

export interface PriceBar {
  timestamp_utc: number;
  date_utc: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  log_return: number;
  return_pct: number;
  ema5: number;
  ema20: number;
  rsi14: number;
  atr14: number;
  volume_ratio: number;
}

export interface DailySentimentPoint {
  date_utc: string;
  s1_sentiment: number;
  s2_sentiment: number;
  social_sentiment: number;
  news_sentiment: number;
  mentions: number;
  s1_mentions: number;
  s2_mentions: number;
}

export interface SocialPost {
  id: string;
  ticker: string;
  source_id: string;
  source_name: string;
  timestamp_utc: string;
  aligned_date_utc: string;
  text: string;
  likes: number;
  reposts: number;
  views: number;
  author_followers: number;
  sentiment_score: number;
  engagement_weight: number;
  url: string;
  is_live: boolean;
}

export interface NewsArticle {
  id: string;
  title: string;
  publisher: string;
  published_utc: string;
  aligned_date_utc: string;
  url: string;
  snippet: string;
  provider: string;
  sentiment_score: number;
}

export interface OosCheckRecord {
  origin_date_utc: string;
  target_date_utc: string;
  origin_close: number;
  predicted_close: number;
  actual_close: number;
  predicted_return_pct: number;
  actual_return_pct: number;
  direction_hit: boolean;
  abs_error_pct: number;
}

export interface AssetReport {
  ticker: string;
  exchange: ExchangeCode;
  name: string;
  local_name: string;
  currency: string;
  current_price: number;
  prev_close: number;
  daily_change_pct: number;
  rsi14: number;
  atr14: number;
  ema5: number;
  ema20: number;
  volume_ratio: number;
  levels: {
    pivot: number;
    support_1: number;
    support_2: number;
    resistance_1: number;
    resistance_2: number;
    swing_high_20d: number;
    swing_low_20d: number;
  };
  sources: {
    source_1_name: string;
    source_2_name: string;
    news_provider: string;
    social_mode: string;
    source_1_status: string;
    source_2_status: string;
  };
  sentiment: {
    total_mentions_10d: number;
    s1_mentions_10d: number;
    s2_mentions_10d: number;
    s1_sentiment_10d: number;
    s2_sentiment_10d: number;
    social_sentiment_10d: number;
    news_sentiment_10d: number;
    composite_sentiment: number;
    sentiment_direction: SentimentDirection;
    cross_source_divergence: number;
    mention_velocity: number;
  };
  prediction: {
    predicted_price_n1: number;
    predicted_return_n1_pct: number;
    prediction_band_low: number;
    prediction_band_high: number;
    position_plan: {
      direction: SentimentDirection;
      position: SignalPosition;
      conviction: "HIGH" | "MEDIUM" | "LOW";
      allocation_pct: number;
      entry_price: number;
      stop_loss: number;
      target_price: number;
      risk_reward: number;
      regime_note: string;
    };
  };
  validation: {
    oos_window_bars: number;
    directional_accuracy_pct: number;
    rmse_pct: number;
    mae_pct: number;
    information_coefficient: number;
    oos_strategy_return_pct: number;
    buy_hold_return_pct: number;
    oos_sharpe_ratio: number;
    recent_checks: OosCheckRecord[];
    all_oos_records: OosCheckRecord[];
  };
  price_history: PriceBar[];
  daily_sentiment: DailySentimentPoint[];
  sample_posts: SocialPost[];
  news_articles: NewsArticle[];
}

export interface PipelineReport {
  generated_at_utc: string;
  duration_sec: number;
  lookback_days: number;
  integrations: {
    apify_configured: boolean;
    exa_configured: boolean;
    market_feed: string;
  };
  exchange_sources: Record<
    ExchangeCode,
    {
      source_1_id: string;
      source_1_name: string;
      source_1_apify_actor: string;
      source_2_id: string;
      source_2_name: string;
      source_2_apify_actor: string;
      fallback_supplement: string;
      timezone: string;
      close_utc: string;
    }
  >;
  summary: {
    total_assets: number;
    total_social_mentions_10d: number;
    total_news_articles: number;
    mean_oos_directional_accuracy_pct: number;
    mean_information_coefficient: number;
    mean_oos_rmse_pct: number;
    mean_oos_strategy_return_pct: number;
    mean_buy_hold_return_pct: number;
  };
  assets: AssetReport[];
  rankings_by_exchange: Record<ExchangeCode, AssetReport[]>;
  errors: Array<{ ticker: string; error: string }>;
}

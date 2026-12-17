import { ExternalLink } from "lucide-react";
import type { AssetReport } from "../types/pipeline";
import { formatPrice, formatSentiment, formatSignedPct, formatUtcShort } from "../utils/format";
import { PricePredictionChart } from "./PricePredictionChart";

interface AssetInspectorPanelProps {
  asset: AssetReport;
}

export function AssetInspectorPanel({ asset }: AssetInspectorPanelProps) {
  const { prediction, sentiment, levels, sources } = asset;
  const plan = prediction.position_plan;

  const isPosLong = plan.position === "LONG";
  const isPosShort = plan.position === "SHORT";
  const posColor = isPosLong
    ? "text-emerald-700 dark:text-emerald-400"
    : isPosShort
    ? "text-rose-700 dark:text-rose-400"
    : "text-amber-700 dark:text-amber-400";

  const predColor =
    prediction.predicted_return_n1_pct >= 0
      ? "text-emerald-700 dark:text-emerald-400"
      : "text-rose-700 dark:text-rose-400";

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
      {/* Header strip */}
      <div className="flex flex-wrap items-start justify-between gap-6 pb-5 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex flex-wrap items-baseline gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
              {asset.exchange}
            </span>
            <span aria-hidden="true">·</span>
            <span>{asset.currency}</span>
            <span aria-hidden="true">·</span>
            <span>{sources.source_1_name} + {sources.source_2_name}</span>
          </div>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {asset.ticker} · {asset.name}{" "}
            <span className="font-normal text-slate-500 dark:text-slate-400">
              ({asset.local_name})
            </span>
          </h2>
        </div>

        <div className="flex flex-wrap items-baseline gap-8">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Spot Close</div>
            <div className="mt-0.5 text-xl font-mono font-semibold text-slate-900 dark:text-slate-100">
              {formatPrice(asset.current_price, asset.currency)}
              <span
                className={`ml-2 text-xs ${
                  asset.daily_change_pct >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {formatSignedPct(asset.daily_change_pct)}
              </span>
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Forecast n+1</div>
            <div className={`mt-0.5 text-xl font-mono font-semibold ${predColor}`}>
              {formatPrice(prediction.predicted_price_n1, asset.currency)}
              <span className="ml-2 text-xs">
                {formatSignedPct(prediction.predicted_return_n1_pct)}
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Band {formatPrice(prediction.prediction_band_low, asset.currency)} –{" "}
              {formatPrice(prediction.prediction_band_high, asset.currency)}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Position Signal</div>
            <div className={`mt-0.5 text-xl font-mono font-semibold ${posColor}`}>
              {plan.position}
              <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                {plan.conviction} · {plan.allocation_pct}% Book
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-column split: Chart on left, Quantitative Trade Plan & Multi-Source Telemetry on right */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7">
          <PricePredictionChart asset={asset} />
        </div>

        <div className="lg:col-span-5 space-y-6 lg:border-l lg:border-slate-100 dark:lg:border-slate-800 lg:pl-8">
          {/* Trade & Support/Resistance Levels */}
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Execution Plan & Support / Resistance
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{plan.regime_note}</p>

            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">Entry / Target</dt>
                <dd className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {formatPrice(plan.entry_price, asset.currency)} → {formatPrice(plan.target_price, asset.currency)}
                </dd>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">Stop Loss / R:R</dt>
                <dd className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {formatPrice(plan.stop_loss, asset.currency)} · {plan.risk_reward}x
                </dd>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">Support S1 / S2</dt>
                <dd className="font-mono font-medium text-emerald-700 dark:text-emerald-400">
                  {formatPrice(levels.support_1, asset.currency)} / {formatPrice(levels.support_2, asset.currency)}
                </dd>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">Resistance R1 / R2</dt>
                <dd className="font-mono font-medium text-rose-700 dark:text-rose-400">
                  {formatPrice(levels.resistance_1, asset.currency)} / {formatPrice(levels.resistance_2, asset.currency)}
                </dd>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">RSI(14) / ATR(14)</dt>
                <dd className="font-mono text-slate-900 dark:text-slate-100">
                  {asset.rsi14.toFixed(1)} / {formatPrice(asset.atr14, asset.currency)}
                </dd>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">Volume / Mention Vel</dt>
                <dd className="font-mono text-slate-900 dark:text-slate-100">
                  {asset.volume_ratio.toFixed(2)}x / {sentiment.mention_velocity.toFixed(2)}x
                </dd>
              </div>
            </dl>
          </div>

          {/* Multi-Source Sentiment Breakdown */}
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Multi-Source Sentiment Decomposition (10D)
            </h3>
            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="text-slate-600 dark:text-slate-300">
                  {sources.source_1_name} ({sentiment.s1_mentions_10d} posts)
                </dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {formatSentiment(sentiment.s1_sentiment_10d)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="text-slate-600 dark:text-slate-300">
                  {sources.source_2_name} ({sentiment.s2_mentions_10d} posts)
                </dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {formatSentiment(sentiment.s2_sentiment_10d)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="text-slate-600 dark:text-slate-300">
                  Exa / News Sentiment ({asset.news_articles.length} articles)
                </dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {formatSentiment(sentiment.news_sentiment_10d)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1">
                <dt className="text-slate-600 dark:text-slate-300">
                  Cross-Source Divergence · Composite
                </dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  Δ {sentiment.cross_source_divergence.toFixed(3)} · {formatSentiment(sentiment.composite_sentiment)} ({sentiment.sentiment_direction})
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* Scraped Social Posts & Exa News Feed */}
      <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div>
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              High-Engagement Social Posts (UTC Aligned)
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {sources.social_mode === "apify_live" ? "Apify Live Scrape" : "Apify Ready · Corpus + Public"}
            </span>
          </div>
          <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/80">
            {asset.sample_posts.slice(0, 5).map((post) => (
              <div key={post.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    <strong className="font-medium text-slate-700 dark:text-slate-200">
                      {post.source_name}
                    </strong>{" "}
                    · {formatUtcShort(post.timestamp_utc)} → Bar {post.aligned_date_utc}
                  </span>
                  <span
                    className={`font-mono font-semibold ${
                      post.sentiment_score >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {formatSentiment(post.sentiment_score)}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                  {post.text}
                </p>
                <div className="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {post.likes} likes · {post.reposts} reposts · {post.views.toLocaleString()} views ·{" "}
                  {post.author_followers.toLocaleString()} followers · wt {post.engagement_weight.toFixed(2)}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:border-l lg:border-slate-100 dark:lg:border-slate-800 lg:pl-8">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recent News Sentiment ({sources.news_provider.includes("exa_live") ? "Exa.com Neural" : "Live News Feed"})
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Last 10 Days</span>
          </div>
          <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/80">
            {asset.news_articles.length === 0 ? (
              <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
                No recent articles matched within the 10-day window.
              </p>
            ) : (
              asset.news_articles.slice(0, 6).map((art) => (
                <div key={art.id} className="py-3">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      {art.publisher} · {formatUtcShort(art.published_utc)}
                    </span>
                    <span
                      className={`font-mono font-semibold ${
                        art.sentiment_score > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : art.sentiment_score < 0
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {formatSentiment(art.sentiment_score)}
                    </span>
                  </div>
                  {art.url && /^https?:\/\//i.test(art.url) ? (
                    <a
                      href={art.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-start gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
                    >
                      <span>{art.title}</span>
                      <ExternalLink className="w-3 h-3 mt-0.5 shrink-0 opacity-60" />
                    </a>
                  ) : (
                    <p className="mt-1 text-xs font-medium text-slate-900 dark:text-slate-100">
                      {art.title}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

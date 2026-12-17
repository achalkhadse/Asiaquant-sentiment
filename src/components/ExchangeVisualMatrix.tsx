import type { AssetReport, ExchangeCode, PipelineReport } from "../types/pipeline";
import { formatPrice, formatSentiment, formatSignedPct } from "../utils/format";

interface ExchangeVisualMatrixProps {
  report: PipelineReport;
  selectedTicker: string;
  onSelectTicker: (ticker: string) => void;
  sortMode: "mentions" | "sentiment" | "return";
}

export function ExchangeVisualMatrix({
  report,
  selectedTicker,
  onSelectTicker,
  sortMode,
}: ExchangeVisualMatrixProps) {
  const exchanges: ExchangeCode[] = ["HKEX", "KRX"];

  const sortAssets = (list: AssetReport[]) => {
    const copy = [...list];
    if (sortMode === "mentions") {
      copy.sort((a, b) => b.sentiment.total_mentions_10d - a.sentiment.total_mentions_10d);
    } else if (sortMode === "sentiment") {
      copy.sort((a, b) => b.sentiment.composite_sentiment - a.sentiment.composite_sentiment);
    } else {
      copy.sort(
        (a, b) => b.prediction.predicted_return_n1_pct - a.prediction.predicted_return_n1_pct
      );
    }
    return copy;
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {exchanges.map((ex) => {
        const cfg = report.exchange_sources[ex];
        const items = sortAssets(report.rankings_by_exchange[ex] ?? []);
        const maxMentions = Math.max(1, ...items.map((i) => i.sentiment.total_mentions_10d));

        return (
          <section
            key={ex}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {ex} Sentiment & Direction Ranking
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {cfg.source_1_name} · {cfg.source_2_name} · Exa News · Close {cfg.close_utc}
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                5 Assets · 10D Window
              </span>
            </div>

            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80">
              {items.map((asset, idx) => {
                const comp = asset.sentiment.composite_sentiment;
                const dir = asset.sentiment.sentiment_direction;
                const pos = asset.prediction.position_plan.position;
                const isSelected = asset.ticker === selectedTicker;
                const mentionPct = (asset.sentiment.total_mentions_10d / maxMentions) * 100;
                const barWidth = Math.min(100, Math.abs(comp) * 260);
                const dirColor =
                  dir === "BULLISH"
                    ? "text-emerald-700 dark:text-emerald-400"
                    : dir === "BEARISH"
                    ? "text-rose-700 dark:text-rose-400"
                    : "text-amber-700 dark:text-amber-400";

                return (
                  <button
                    key={asset.ticker}
                    type="button"
                    onClick={() => onSelectTicker(asset.ticker)}
                    className={`w-full text-left py-3 px-2.5 -mx-2.5 rounded-lg transition-colors grid grid-cols-12 items-center gap-3 ${
                      isSelected
                        ? "bg-blue-50/70 dark:bg-blue-950/30"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    }`}
                  >
                    {/* Rank & Ticker */}
                    <div className="col-span-4 min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="text-xs font-mono text-slate-400 w-4 shrink-0">
                          0{idx + 1}
                        </span>
                        <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {asset.ticker}
                        </span>
                      </div>
                      <div className="pl-6 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {asset.name} · {formatPrice(asset.current_price, asset.currency)}
                      </div>
                    </div>

                    {/* Visual Mention Volume + Sentiment Polarity Bar */}
                    <div className="col-span-4 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        <span>{asset.sentiment.total_mentions_10d} posts</span>
                        <span className={dirColor}>
                          {formatSentiment(comp)} · {dir}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 items-center">
                        {/* Mention bar */}
                        <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                          <div
                            className="h-full bg-slate-700 dark:bg-slate-300"
                            style={{ width: `${mentionPct}%` }}
                          />
                        </div>
                        {/* Centered sentiment polarity bar */}
                        <div className="relative h-1.5 bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-400/60" />
                          <div
                            className={`absolute top-0 bottom-0 ${
                              comp >= 0 ? "bg-emerald-600" : "bg-rose-600"
                            }`}
                            style={{
                              left: comp >= 0 ? "50%" : `${50 - barWidth / 2}%`,
                              width: `${barWidth / 2}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Position & n+1 Return */}
                    <div className="col-span-4 text-right font-mono">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {formatPrice(asset.prediction.predicted_price_n1, asset.currency)}
                        <span
                          className={`ml-1.5 ${
                            asset.prediction.predicted_return_n1_pct >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {formatSignedPct(asset.prediction.predicted_return_n1_pct)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {pos} · Hit {asset.validation.directional_accuracy_pct.toFixed(1)}%
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

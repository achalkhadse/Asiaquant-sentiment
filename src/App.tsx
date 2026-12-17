import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Moon, RefreshCw, Search, Sun } from "lucide-react";
import type { AssetReport, ExchangeCode, PipelineReport } from "./types/pipeline";
import { formatPrice, formatSentiment, formatSignedPct, formatUtcShort } from "./utils/format";
import { ExchangeVisualMatrix } from "./components/ExchangeVisualMatrix";
import { AssetInspectorPanel } from "./components/AssetInspectorPanel";
import { ValidationAuditView } from "./components/ValidationAuditView";
import { PipelineArchitectureView } from "./components/PipelineArchitectureView";

type NavTab = "overview" | "rankings" | "validation" | "pipeline";
type ExchangeFilter = "ALL" | ExchangeCode;
type SortMode = "mentions" | "sentiment" | "return";

export default function App() {
  const [report, setReport] = useState<PipelineReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [lastRunLog, setLastRunLog] = useState<string>("");

  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [exchangeFilter, setExchangeFilter] = useState<ExchangeFilter>("ALL");
  const [sortMode, setSortMode] = useState<SortMode>("mentions");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedTicker, setSelectedTicker] = useState<string>("0700.HK");
  const [darkMode, setDarkMode] = useState<boolean>(false);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/report");
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as PipelineReport;
      setReport(data);
      if (data.assets.length > 0 && !data.assets.some((a) => a.ticker === selectedTicker)) {
        setSelectedTicker(data.assets[0].ticker);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load pipeline report");
    } finally {
      setLoading(false);
    }
  }, [selectedTicker]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleRunPipeline = async (exchange: ExchangeFilter = "ALL") => {
    setIsRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/pipeline/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exchange }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Pipeline failed (${res.status})`);
      }
      const data = (await res.json()) as { report: PipelineReport; log: string };
      setReport(data.report);
      setLastRunLog(data.log || "Pipeline run completed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pipeline execution failed");
    } finally {
      setIsRunning(false);
    }
  };

  const filteredAssets = useMemo<AssetReport[]>(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = report.assets.filter((a) => {
      if (exchangeFilter !== "ALL" && a.exchange !== exchangeFilter) return false;
      if (!q) return true;
      return (
        a.ticker.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.local_name.toLowerCase().includes(q)
      );
    });
    list.sort((a, b) => {
      if (sortMode === "mentions") {
        return b.sentiment.total_mentions_10d - a.sentiment.total_mentions_10d;
      }
      if (sortMode === "sentiment") {
        return b.sentiment.composite_sentiment - a.sentiment.composite_sentiment;
      }
      return b.prediction.predicted_return_n1_pct - a.prediction.predicted_return_n1_pct;
    });
    return list;
  }, [report, exchangeFilter, searchQuery, sortMode]);

  const selectedAsset = useMemo<AssetReport | null>(() => {
    if (!report || report.assets.length === 0) return null;
    return (
      report.assets.find((a) => a.ticker === selectedTicker) ??
      filteredAssets[0] ??
      report.assets[0]
    );
  }, [report, selectedTicker, filteredAssets]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <svg
              className="w-6 h-6 shrink-0"
              viewBox="0 0 32 32"
              fill="none"
              aria-hidden="true"
            >
              <rect width="32" height="32" rx="6" className="fill-slate-900 dark:fill-slate-100" />
              <rect x="6.5" y="13" width="3" height="6" rx="0.5" fill="#38BDF8" />
              <path d="M8 22V11" stroke="#38BDF8" strokeWidth="1.75" strokeLinecap="round" />
              <rect x="14.5" y="11" width="3" height="9" rx="0.5" fill="#10B981" />
              <path d="M16 24V10" stroke="#10B981" strokeWidth="1.75" strokeLinecap="round" />
              <rect x="22.5" y="9" width="3" height="8" rx="0.5" className="fill-white dark:fill-slate-900" />
              <path d="M24 21V7" className="stroke-white dark:stroke-slate-900" strokeWidth="1.75" strokeLinecap="round" />
            </svg>
            <span>AsiaQuant Sentiment</span>
          </button>

          {/* Zone 2: 4 Single-line Text Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(
              [
                ["overview", "Overview"],
                ["rankings", "Exchange Rankings"],
                ["validation", "Validation & Audit"],
                ["pipeline", "Python Pipeline"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === id
                    ? "border-blue-700 dark:border-blue-400 text-slate-900 dark:text-slate-100"
                    : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary CTA Button */}
          <div className="shrink-0">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => void handleRunPipeline("ALL")}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRunning ? "animate-spin" : ""}`} />
              <span>{isRunning ? "Running Python..." : "Run Python Pipeline"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
        {/* Mobile nav fallback */}
        <div className="flex md:hidden items-center gap-2 overflow-x-auto pb-1">
          {(
            [
              ["overview", "Overview"],
              ["rankings", "Exchange Rankings"],
              ["validation", "Validation & Audit"],
              ["pipeline", "Python Pipeline"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 ${
                activeTab === id
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Hero / Workspace Intro + Controls Toolbar */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              HKEX & KRX Multi-Source Sentiment Forecast (n+1)
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {report
                ? `Updated ${formatUtcShort(report.generated_at_utc)} · ${report.integrations.market_feed} · Apify ${
                    report.integrations.apify_configured ? "Connected" : "Ready (Replay + Telegram)"
                  } · Exa ${report.integrations.exa_configured ? "Connected" : "Ready (Live News RSS)"}`
                : "Ingesting social discussion feeds, Exa news sentiment, and OHLCV bars..."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Exchange Segmented Filter */}
            <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
              {(
                [
                  ["ALL", "All (10)"],
                  ["HKEX", "HKEX (5)"],
                  ["KRX", "KRX (5)"],
                ] as const
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setExchangeFilter(val)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    exchangeFilter === val
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {/* Sort Segmented Control */}
            <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
              {(
                [
                  ["mentions", "Sort: Mentions"],
                  ["sentiment", "Sentiment"],
                  ["return", "n+1 Return"],
                ] as const
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setSortMode(val)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    sortMode === val
                      ? "bg-blue-700 text-white dark:bg-blue-600"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter ticker..."
                aria-label="Filter ticker or company name"
                className="pl-8 pr-3 py-1.5 w-36 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <a
              href="/api/export/csv"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </a>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Toggle color theme"
              className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </section>

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-4">
            <span className="text-xs text-rose-800 dark:text-rose-200">{error}</span>
            <button
              type="button"
              onClick={() => void loadReport()}
              className="px-3 py-1.5 text-xs font-medium bg-rose-700 text-white rounded-lg hover:bg-rose-800 whitespace-nowrap shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {loading && !report ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((k) => (
                <div
                  key={k}
                  className="h-24 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
                />
              ))}
            </div>
            <div className="h-96 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          </div>
        ) : report ? (
          <>
            {/* 4-Column KPI Summary Row */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  10-Day Multi-Source Corpus
                </div>
                <div className="mt-1.5 text-2xl font-mono font-bold text-slate-900 dark:text-slate-100">
                  {report.summary.total_social_mentions_10d.toLocaleString()}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Social posts · {report.summary.total_news_articles} news articles
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Mean OOS Directional Accuracy
                </div>
                <div className="mt-1.5 text-2xl font-mono font-bold text-slate-900 dark:text-slate-100">
                  {report.summary.mean_oos_directional_accuracy_pct.toFixed(1)}%
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Walk-forward Ridge · RMSE {report.summary.mean_oos_rmse_pct.toFixed(2)}%
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Out-of-Sample Information Coeff
                </div>
                <div className="mt-1.5 text-2xl font-mono font-bold text-slate-900 dark:text-slate-100">
                  {report.summary.mean_information_coefficient >= 0 ? "+" : ""}
                  {report.summary.mean_information_coefficient.toFixed(3)}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Cross-asset Pearson IC (t → t+1)
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  OOS Model Return vs Buy & Hold
                </div>
                <div
                  className={`mt-1.5 text-2xl font-mono font-bold ${
                    report.summary.mean_oos_strategy_return_pct >= 0
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-rose-700 dark:text-rose-400"
                  }`}
                >
                  {formatSignedPct(report.summary.mean_oos_strategy_return_pct)}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Benchmark {formatSignedPct(report.summary.mean_buy_hold_return_pct)}
                </div>
              </div>
            </section>

            {/* Route Views */}
            {activeTab === "overview" && (
              <>
                <ExchangeVisualMatrix
                  report={report}
                  selectedTicker={selectedAsset?.ticker ?? ""}
                  onSelectTicker={setSelectedTicker}
                  sortMode={sortMode}
                />

                {/* Full High-Density Equity Screener Table */}
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      Complete Asset Signal & Support/Resistance Matrix
                    </h2>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Click any row to inspect n+1 forecast, social posts, and news
                    </span>
                  </div>

                  {filteredAssets.length === 0 ? (
                    <div className="py-10 text-center space-y-2">
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        No assets match "{searchQuery}".
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setExchangeFilter("ALL");
                        }}
                        className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg"
                      >
                        Reset Filters
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                            <th className="py-2.5 text-left font-medium">Ticker / Asset</th>
                            <th className="py-2.5 text-left font-medium">Exch</th>
                            <th className="py-2.5 text-right font-medium">Price</th>
                            <th className="py-2.5 text-right font-medium">10D Posts</th>
                            <th className="py-2.5 text-right font-medium">Sentiment</th>
                            <th className="py-2.5 text-left font-medium pl-4">Direction · Pos</th>
                            <th className="py-2.5 text-right font-medium">Support S1</th>
                            <th className="py-2.5 text-right font-medium">Resistance R1</th>
                            <th className="py-2.5 text-right font-medium">n+1 Target</th>
                            <th className="py-2.5 text-right font-medium">OOS Hit</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          {filteredAssets.map((a) => {
                            const isSel = a.ticker === selectedAsset?.ticker;
                            const dir = a.sentiment.sentiment_direction;
                            const pos = a.prediction.position_plan.position;
                            return (
                              <tr
                                key={a.ticker}
                                onClick={() => setSelectedTicker(a.ticker)}
                                className={`h-11 cursor-pointer transition-colors ${
                                  isSel
                                    ? "bg-blue-50/70 dark:bg-blue-950/30"
                                    : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                }`}
                              >
                                <td className="font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                  {a.ticker}{" "}
                                  <span className="font-sans font-normal text-slate-500 dark:text-slate-400">
                                    · {a.name}
                                  </span>
                                </td>
                                <td className="text-slate-600 dark:text-slate-300">{a.exchange}</td>
                                <td className="text-right font-mono text-slate-900 dark:text-slate-100">
                                  {formatPrice(a.current_price, a.currency)}
                                </td>
                                <td className="text-right font-mono text-slate-600 dark:text-slate-400">
                                  {a.sentiment.total_mentions_10d}
                                </td>
                                <td
                                  className={`text-right font-mono font-semibold ${
                                    a.sentiment.composite_sentiment >= 0
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-rose-600 dark:text-rose-400"
                                  }`}
                                >
                                  {formatSentiment(a.sentiment.composite_sentiment)}
                                </td>
                                <td className="pl-4 font-mono whitespace-nowrap">
                                  <span
                                    className={
                                      dir === "BULLISH"
                                        ? "text-emerald-700 dark:text-emerald-400"
                                        : dir === "BEARISH"
                                        ? "text-rose-700 dark:text-rose-400"
                                        : "text-amber-700 dark:text-amber-400"
                                    }
                                  >
                                    {dir}
                                  </span>
                                  <span className="text-slate-400 mx-1">·</span>
                                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                                    {pos}
                                  </span>
                                </td>
                                <td className="text-right font-mono text-emerald-700 dark:text-emerald-400">
                                  {formatPrice(a.levels.support_1, a.currency)}
                                </td>
                                <td className="text-right font-mono text-rose-700 dark:text-rose-400">
                                  {formatPrice(a.levels.resistance_1, a.currency)}
                                </td>
                                <td
                                  className={`text-right font-mono font-semibold ${
                                    a.prediction.predicted_return_n1_pct >= 0
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-rose-600 dark:text-rose-400"
                                  }`}
                                >
                                  {formatPrice(a.prediction.predicted_price_n1, a.currency)} (
                                  {formatSignedPct(a.prediction.predicted_return_n1_pct)})
                                </td>
                                <td className="text-right font-mono text-slate-900 dark:text-slate-100">
                                  {a.validation.directional_accuracy_pct.toFixed(1)}%
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {selectedAsset && <AssetInspectorPanel asset={selectedAsset} />}
              </>
            )}

            {activeTab === "rankings" && (
              <>
                <ExchangeVisualMatrix
                  report={report}
                  selectedTicker={selectedAsset?.ticker ?? ""}
                  onSelectTicker={setSelectedTicker}
                  sortMode={sortMode}
                />
                {selectedAsset && <AssetInspectorPanel asset={selectedAsset} />}
              </>
            )}

            {activeTab === "validation" && (
              <ValidationAuditView
                report={report}
                selectedTicker={selectedAsset?.ticker ?? ""}
                onSelectTicker={setSelectedTicker}
              />
            )}

            {activeTab === "pipeline" && (
              <PipelineArchitectureView
                report={report}
                onRunPipeline={handleRunPipeline}
                isRunning={isRunning}
                lastRunLog={lastRunLog}
              />
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}

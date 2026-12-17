import { useEffect, useState } from "react";
import type { PipelineReport } from "../types/pipeline";

interface PipelineArchitectureViewProps {
  report: PipelineReport;
  onRunPipeline: (exchange: "ALL" | "HKEX" | "KRX") => Promise<void>;
  isRunning: boolean;
  lastRunLog: string;
}

const PYTHON_FILES = [
  "run_pipeline.py",
  "apify_scraper.py",
  "exa_news.py",
  "sentiment_engine.py",
  "predictor.py",
  "market_data.py",
  "config.py",
  "requirements.txt",
];

export function PipelineArchitectureView({
  report,
  onRunPipeline,
  isRunning,
  lastRunLog,
}: PipelineArchitectureViewProps) {
  const [selectedFile, setSelectedFile] = useState<string>("run_pipeline.py");
  const [sourceCode, setSourceCode] = useState<string>("");
  const [loadingCode, setLoadingCode] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    setLoadingCode(true);
    fetch(`/api/pipeline/source/${encodeURIComponent(selectedFile)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) {
          setSourceCode(typeof data.content === "string" ? data.content : "Unable to load file.");
        }
      })
      .catch(() => {
        if (!cancelled) setSourceCode("Failed to fetch Python source file.");
      })
      .finally(() => {
        if (!cancelled) setLoadingCode(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedFile]);

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Python Sentiment Pipeline & Data Connectors
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Modular Python 3.11 ETL + Ridge Forecasting Engine · Last run {report.duration_sec}s
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(["ALL", "HKEX", "KRX"] as const).map((ex) => (
              <button
                key={ex}
                type="button"
                disabled={isRunning}
                onClick={() => onRunPipeline(ex)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                {isRunning ? "Running..." : `Run ${ex}`}
              </button>
            ))}
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
          <div>
            <dt className="font-semibold text-slate-900 dark:text-slate-100">
              01. Apify Social Scrapers
            </dt>
            <dd className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed">
              {report.integrations.apify_configured
                ? "APIFY_API_TOKEN active — running live Apify Actors against LIHKG, Futu/Moomoo, Naver 종목토론실, and Blind."
                : "Ready for APIFY_API_TOKEN in environment Secrets. Currently combining public Telegram channels with deterministic historical social corpus aligned to live market bars."}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-900 dark:text-slate-100">
              02. Exa.com Neural News
            </dt>
            <dd className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed">
              {report.integrations.exa_configured
                ? "EXA_API_KEY active — querying Exa neural search over the 10-day window."
                : "Ready for EXA_API_KEY in environment Secrets. Currently ingesting live news via Yahoo Finance Search & Google News RSS."}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-900 dark:text-slate-100">
              03. Market OHLCV & Ridge OOS
            </dt>
            <dd className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed">
              {report.integrations.market_feed} · UTC close alignment prevents look-ahead leakage; Ridge (L2 α=4.5) evaluated via expanding-window walk-forward validation.
            </dd>
          </div>
        </dl>

        {lastRunLog && (
          <div className="mt-5 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
            {lastRunLog}
          </div>
        )}
      </section>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Python Source Modules (/pipeline)
          </h3>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {PYTHON_FILES.map((file) => (
              <button
                key={file}
                type="button"
                onClick={() => setSelectedFile(file)}
                className={`px-2.5 py-1 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedFile === file
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                {file}
              </button>
            ))}
          </div>
        </div>

        <pre className="mt-4 p-4 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto max-h-[480px] leading-relaxed">
          {loadingCode ? "Loading Python module..." : sourceCode}
        </pre>
      </section>
    </div>
  );
}

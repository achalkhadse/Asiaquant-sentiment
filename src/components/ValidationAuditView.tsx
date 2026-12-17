import type { AssetReport, PipelineReport } from "../types/pipeline";
import { formatPrice, formatSignedPct } from "../utils/format";

interface ValidationAuditViewProps {
  report: PipelineReport;
  selectedTicker: string;
  onSelectTicker: (ticker: string) => void;
}

export function ValidationAuditView({
  report,
  selectedTicker,
  onSelectTicker,
}: ValidationAuditViewProps) {
  const selectedAsset: AssetReport =
    report.assets.find((a) => a.ticker === selectedTicker) ?? report.assets[0];

  if (!selectedAsset) {
    return null;
  }

  // Build cumulative OOS strategy vs buy-and-hold equity curve
  const records = selectedAsset.validation.all_oos_records;
  let stratCum = 1.0;
  let bhCum = 1.0;
  const curve = records.map((r) => {
    const pos = r.predicted_return_pct > 0.08 ? 1 : r.predicted_return_pct < -0.08 ? -1 : 0;
    stratCum *= 1 + (pos * r.actual_return_pct) / 100;
    bhCum *= 1 + r.actual_return_pct / 100;
    return {
      date: r.target_date_utc,
      stratPct: (stratCum - 1) * 100,
      bhPct: (bhCum - 1) * 100,
    };
  });

  const width = 620;
  const height = 190;
  const padL = 42;
  const padR = 20;
  const padT = 16;
  const padB = 26;
  const vals = [0, ...curve.map((c) => c.stratPct), ...curve.map((c) => c.bhPct)];
  const minV = Math.min(...vals) - 1;
  const maxV = Math.max(...vals) + 1;
  const span = Math.max(1e-4, maxV - minV);
  const xFor = (i: number) => padL + (i / Math.max(1, curve.length - 1)) * (width - padL - padR);
  const yFor = (v: number) => padT + (1 - (v - minV) / span) * (height - padT - padB);

  const stratPath = curve
    .map((c, i) => `${i === 0 ? "M" : "L"} ${xFor(i).toFixed(1)} ${yFor(c.stratPct).toFixed(1)}`)
    .join(" ");
  const bhPath = curve
    .map((c, i) => `${i === 0 ? "M" : "L"} ${xFor(i).toFixed(1)} ${yFor(c.bhPct).toFixed(1)}`)
    .join(" ");

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Walk-Forward Out-of-Sample Validation & n+1 Audit
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Expanding-window Ridge Regression (L2 α=4.5) trained strictly on [0..t-1] with UTC post-close alignment to prevent look-ahead bias.
            </p>
          </div>
          <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
            Universe Mean Hit Rate {report.summary.mean_oos_directional_accuracy_pct}% · Mean IC{" "}
            {report.summary.mean_information_coefficient} · Strategy{" "}
            {formatSignedPct(report.summary.mean_oos_strategy_return_pct)} vs B&H{" "}
            {formatSignedPct(report.summary.mean_buy_hold_return_pct)}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* OOS Equity Curve */}
          <div className="lg:col-span-5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {selectedAsset.ticker} Cumulative OOS Return ({records.length} bars)
              </span>
              <span className="font-mono text-slate-500 dark:text-slate-400">
                <span className="text-blue-600 dark:text-blue-400">Model {formatSignedPct(selectedAsset.validation.oos_strategy_return_pct)}</span>
                {" · "}
                <span>B&H {formatSignedPct(selectedAsset.validation.buy_hold_return_pct)}</span>
              </span>
            </div>

            <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 w-full h-auto">
              <line
                x1={padL}
                x2={width - padR}
                y1={yFor(0)}
                y2={yFor(0)}
                stroke="#94A3B8"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text x={4} y={yFor(0) + 3} className="fill-slate-500 text-[10px] font-mono">
                0.0%
              </text>
              <text x={4} y={padT + 8} className="fill-slate-500 text-[10px] font-mono">
                {maxV.toFixed(1)}%
              </text>
              <text x={4} y={height - padB} className="fill-slate-500 text-[10px] font-mono">
                {minV.toFixed(1)}%
              </text>
              {bhPath && (
                <path d={bhPath} fill="none" stroke="#94A3B8" strokeWidth="1.6" strokeDasharray="3 3" />
              )}
              {stratPath && <path d={stratPath} fill="none" stroke="#1D4ED8" strokeWidth="2.2" />}
              {curve.length > 1 && (
                <>
                  <text x={padL} y={height - 6} className="fill-slate-500 text-[10px] font-mono">
                    {curve[0].date}
                  </text>
                  <text
                    x={width - padR}
                    y={height - 6}
                    textAnchor="end"
                    className="fill-slate-500 text-[10px] font-mono"
                  >
                    {curve[curve.length - 1].date}
                  </text>
                </>
              )}
            </svg>
          </div>

          {/* Last 6 OOS Predictions Check Your Results Table */}
          <div className="lg:col-span-7 lg:border-l lg:border-slate-100 dark:lg:border-slate-800 lg:pl-8">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {selectedAsset.ticker} Recent Out-of-Sample t → t+1 Verification
            </h3>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 text-left font-medium">Target Date</th>
                    <th className="py-2 text-right font-medium">Origin Close</th>
                    <th className="py-2 text-right font-medium">Predicted n+1</th>
                    <th className="py-2 text-right font-medium">Actual Close</th>
                    <th className="py-2 text-right font-medium">Abs Err</th>
                    <th className="py-2 text-right font-medium">Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono">
                  {selectedAsset.validation.recent_checks.map((chk) => (
                    <tr key={chk.target_date_utc} className="h-9">
                      <td className="text-slate-700 dark:text-slate-300">{chk.target_date_utc}</td>
                      <td className="text-right text-slate-600 dark:text-slate-400">
                        {formatPrice(chk.origin_close, selectedAsset.currency)}
                      </td>
                      <td className="text-right text-slate-900 dark:text-slate-100">
                        {formatPrice(chk.predicted_close, selectedAsset.currency)}{" "}
                        <span className="text-[11px] text-slate-500">
                          ({formatSignedPct(chk.predicted_return_pct)})
                        </span>
                      </td>
                      <td className="text-right text-slate-900 dark:text-slate-100">
                        {formatPrice(chk.actual_close, selectedAsset.currency)}{" "}
                        <span
                          className={`text-[11px] ${
                            chk.actual_return_pct >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          ({formatSignedPct(chk.actual_return_pct)})
                        </span>
                      </td>
                      <td className="text-right text-slate-600 dark:text-slate-400">
                        {chk.abs_error_pct.toFixed(2)}%
                      </td>
                      <td
                        className={`text-right font-semibold ${
                          chk.direction_hit
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {chk.direction_hit ? "HIT" : "MISS"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Full 10-Ticker OOS Metrics Matrix */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Universe Out-of-Sample Benchmark Scorecard
        </h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 text-left font-medium">Ticker</th>
                <th className="py-2.5 text-left font-medium">Exchange</th>
                <th className="py-2.5 text-right font-medium">OOS Bars</th>
                <th className="py-2.5 text-right font-medium">Hit Rate</th>
                <th className="py-2.5 text-right font-medium">RMSE</th>
                <th className="py-2.5 text-right font-medium">MAE</th>
                <th className="py-2.5 text-right font-medium">Pearson IC</th>
                <th className="py-2.5 text-right font-medium">OOS Strategy</th>
                <th className="py-2.5 text-right font-medium">Buy & Hold</th>
                <th className="py-2.5 text-right font-medium">Sharpe</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {report.assets.map((a) => {
                const v = a.validation;
                const active = a.ticker === selectedAsset.ticker;
                return (
                  <tr
                    key={a.ticker}
                    onClick={() => onSelectTicker(a.ticker)}
                    className={`h-10 cursor-pointer transition-colors ${
                      active
                        ? "bg-blue-50/70 dark:bg-blue-950/30"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    }`}
                  >
                    <td className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {a.ticker}{" "}
                      <span className="font-sans font-normal text-slate-500 dark:text-slate-400">
                        · {a.name}
                      </span>
                    </td>
                    <td className="text-slate-600 dark:text-slate-300">{a.exchange}</td>
                    <td className="text-right font-mono text-slate-600 dark:text-slate-400">
                      {v.oos_window_bars}
                    </td>
                    <td className="text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {v.directional_accuracy_pct.toFixed(1)}%
                    </td>
                    <td className="text-right font-mono text-slate-600 dark:text-slate-400">
                      {v.rmse_pct.toFixed(2)}%
                    </td>
                    <td className="text-right font-mono text-slate-600 dark:text-slate-400">
                      {v.mae_pct.toFixed(2)}%
                    </td>
                    <td className="text-right font-mono text-slate-900 dark:text-slate-100">
                      {v.information_coefficient.toFixed(3)}
                    </td>
                    <td
                      className={`text-right font-mono font-semibold ${
                        v.oos_strategy_return_pct >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {formatSignedPct(v.oos_strategy_return_pct)}
                    </td>
                    <td className="text-right font-mono text-slate-600 dark:text-slate-400">
                      {formatSignedPct(v.buy_hold_return_pct)}
                    </td>
                    <td className="text-right font-mono text-slate-900 dark:text-slate-100">
                      {v.oos_sharpe_ratio.toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

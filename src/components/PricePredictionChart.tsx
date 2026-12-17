import { useState } from "react";
import type { AssetReport } from "../types/pipeline";
import { formatPrice, formatSentiment, formatSignedPct } from "../utils/format";

interface PricePredictionChartProps {
  asset: AssetReport;
}

export function PricePredictionChart({ asset }: PricePredictionChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [showEma, setShowEma] = useState<boolean>(true);

  const bars = asset.price_history.slice(-22);
  const sentMap = new Map(asset.daily_sentiment.map((d) => [d.date_utc, d]));

  const width = 760;
  const priceHeight = 235;
  const sentHeight = 90;
  const padLeft = 18;
  const padRight = 84;
  const padTop = 18;
  const plotW = width - padLeft - padRight;

  const predPrice = asset.prediction.predicted_price_n1;
  const bandLow = asset.prediction.prediction_band_low;
  const bandHigh = asset.prediction.prediction_band_high;
  const { support_1, resistance_1 } = asset.levels;

  const allPrices = [
    ...bars.map((b) => b.high),
    ...bars.map((b) => b.low),
    predPrice,
    bandLow,
    bandHigh,
    support_1,
    resistance_1,
  ];
  const minP = Math.min(...allPrices) * 0.992;
  const maxP = Math.max(...allPrices) * 1.008;
  const spanP = Math.max(1e-6, maxP - minP);

  const totalSteps = bars.length + 1; // +1 for n+1 forecast slot
  const xFor = (idx: number) => padLeft + (idx / Math.max(1, totalSteps - 1)) * plotW;
  const yForPrice = (p: number) => padTop + (1 - (p - minP) / spanP) * (priceHeight - padTop - 16);

  const closeLine = bars
    .map((b, i) => `${i === 0 ? "M" : "L"} ${xFor(i).toFixed(1)} ${yForPrice(b.close).toFixed(1)}`)
    .join(" ");

  const ema20Line = bars
    .map((b, i) => `${i === 0 ? "M" : "L"} ${xFor(i).toFixed(1)} ${yForPrice(b.ema20).toFixed(1)}`)
    .join(" ");

  const lastIdx = bars.length - 1;
  const xLast = xFor(lastIdx);
  const yLast = yForPrice(bars[lastIdx].close);
  const xNext = xFor(bars.length);
  const yPred = yForPrice(predPrice);
  const yBandTop = yForPrice(bandHigh);
  const yBandBot = yForPrice(bandLow);

  const isPredUp = asset.prediction.predicted_return_n1_pct >= 0;
  const predStroke = isPredUp ? "#059669" : "#DC2626";

  const activeBar = hoverIdx !== null && hoverIdx < bars.length ? bars[hoverIdx] : bars[lastIdx];
  const activeSent = sentMap.get(activeBar.date_utc);

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
            {activeBar.date_utc} UTC
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Close{" "}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {formatPrice(activeBar.close, asset.currency)}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            1D{" "}
            <strong
              className={`font-mono ${
                activeBar.return_pct >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {formatSignedPct(activeBar.return_pct)}
            </strong>
          </span>
          {activeSent && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Social Sent{" "}
                <strong className="font-mono text-slate-900 dark:text-slate-100">
                  {formatSentiment(activeSent.social_sentiment)}
                </strong>
                {" "}({activeSent.mentions} posts)
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowEma((v) => !v)}
          className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
            showEma
              ? "border-blue-600/30 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-500/30"
              : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400"
          }`}
        >
          20-Day EMA {showEma ? "On" : "Off"}
        </button>
      </div>

      <div className="mt-3 overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${priceHeight + sentHeight + 30}`}
          className="w-full h-auto min-w-[600px] select-none"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Resistance R1 */}
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={yForPrice(resistance_1)}
            y2={yForPrice(resistance_1)}
            stroke="#DC2626"
            strokeOpacity="0.45"
            strokeDasharray="4 4"
            strokeWidth="1"
          />
          <text
            x={width - padRight + 6}
            y={yForPrice(resistance_1) + 4}
            className="fill-rose-600 dark:fill-rose-400 text-[10px] font-mono"
          >
            R1 {formatPrice(resistance_1, asset.currency)}
          </text>

          {/* Support S1 */}
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={yForPrice(support_1)}
            y2={yForPrice(support_1)}
            stroke="#059669"
            strokeOpacity="0.55"
            strokeDasharray="4 4"
            strokeWidth="1"
          />
          <text
            x={width - padRight + 6}
            y={yForPrice(support_1) + 4}
            className="fill-emerald-600 dark:fill-emerald-400 text-[10px] font-mono"
          >
            S1 {formatPrice(support_1, asset.currency)}
          </text>

          {/* n+1 Forecast Confidence Cone */}
          <polygon
            points={`${xLast},${yLast} ${xNext},${yBandTop} ${xNext},${yBandBot}`}
            fill={predStroke}
            fillOpacity="0.14"
          />

          {/* 20-day EMA */}
          {showEma && (
            <path
              d={ema20Line}
              fill="none"
              stroke="#64748B"
              strokeWidth="1.25"
              strokeDasharray="2 3"
              opacity="0.7"
            />
          )}

          {/* Close price curve */}
          <path
            d={closeLine}
            fill="none"
            stroke="currentColor"
            className="text-slate-900 dark:text-slate-100"
            strokeWidth="2"
          />

          {/* n -> n+1 Forecast trajectory */}
          <line
            x1={xLast}
            y1={yLast}
            x2={xNext}
            y2={yPred}
            stroke={predStroke}
            strokeWidth="2.2"
            strokeDasharray="4 2"
          />
          <circle cx={xNext} cy={yPred} r="4.5" fill={predStroke} />
          <text
            x={width - padRight + 6}
            y={yPred + 4}
            fill={predStroke}
            className="text-[10px] font-mono font-semibold"
          >
            n+1 {formatPrice(predPrice, asset.currency)}
          </text>

          {/* Bar hover columns & points */}
          {bars.map((b, i) => {
            const cx = xFor(i);
            const cy = yForPrice(b.close);
            const isHovered = hoverIdx === i;
            return (
              <g key={b.date_utc}>
                {isHovered && (
                  <line
                    x1={cx}
                    x2={cx}
                    y1={padTop}
                    y2={priceHeight + sentHeight}
                    stroke="#94A3B8"
                    strokeDasharray="2 2"
                    strokeWidth="1"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 4 : 2}
                  className="fill-slate-900 dark:fill-slate-100"
                />
                <rect
                  x={cx - plotW / totalSteps / 2}
                  y={0}
                  width={plotW / totalSteps}
                  height={priceHeight + sentHeight}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(i)}
                />
              </g>
            );
          })}

          {/* Lower panel: Daily Social Sentiment Polarity */}
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={priceHeight + 8}
            y2={priceHeight + 8}
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-800"
            strokeWidth="1"
          />
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={priceHeight + 8 + sentHeight / 2}
            y2={priceHeight + 8 + sentHeight / 2}
            stroke="currentColor"
            className="text-slate-300 dark:text-slate-700"
            strokeDasharray="2 2"
            strokeWidth="1"
          />
          <text
            x={width - padRight + 6}
            y={priceHeight + 8 + sentHeight / 2 + 3}
            className="fill-slate-500 text-[10px] font-mono"
          >
            Sent 0.00
          </text>

          {bars.map((b, i) => {
            const s = sentMap.get(b.date_utc);
            if (!s) return null;
            const cx = xFor(i);
            const midY = priceHeight + 8 + sentHeight / 2;
            const barH = Math.min(sentHeight / 2 - 4, Math.abs(s.social_sentiment) * (sentHeight * 0.9));
            const yTop = s.social_sentiment >= 0 ? midY - barH : midY;
            const fill = s.social_sentiment >= 0 ? "#059669" : "#DC2626";
            return (
              <rect
                key={`s_${b.date_utc}`}
                x={cx - 5}
                y={yTop}
                width={10}
                height={Math.max(2, barH)}
                rx={1.5}
                fill={fill}
                fillOpacity={hoverIdx === i ? 0.95 : 0.68}
              />
            );
          })}

          {/* X-axis UTC date labels */}
          {[0, Math.floor(bars.length / 2), bars.length - 1].map((idx) => (
            <text
              key={`lbl_${idx}`}
              x={xFor(idx)}
              y={priceHeight + sentHeight + 24}
              textAnchor="middle"
              className="fill-slate-500 text-[10px] font-mono"
            >
              {bars[idx].date_utc.slice(5)}
            </text>
          ))}
          <text
            x={xNext}
            y={priceHeight + sentHeight + 24}
            textAnchor="middle"
            fill={predStroke}
            className="text-[10px] font-mono font-semibold"
          >
            n+1
          </text>
        </svg>
      </div>
    </div>
  );
}

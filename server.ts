import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, "data");
const REPORT_PATH = path.resolve(DATA_DIR, "pipeline_report.json");
const PIPELINE_DIR = path.resolve(__dirname, "pipeline");
const PIPELINE_SCRIPT = path.resolve(PIPELINE_DIR, "run_pipeline.py");

const ALLOWED_EXCHANGES = new Set(["ALL", "HKEX", "KRX"]);
const ALLOWED_PIPELINE_FILES = new Set([
  "config.py",
  "market_data.py",
  "apify_scraper.py",
  "exa_news.py",
  "sentiment_engine.py",
  "predictor.py",
  "run_pipeline.py",
  "requirements.txt",
]);

let activeRunPromise: Promise<{ report: unknown; log: string }> | null = null;

async function resolvePythonBinary(): Promise<{ cmd: string; prefixArgs: string[] }> {
  const customBin = process.env.PYTHON_BIN?.trim();
  const candidates: Array<{ cmd: string; prefixArgs: string[] }> = customBin
    ? [{ cmd: customBin, prefixArgs: [] }]
    : [
        { cmd: "python3", prefixArgs: [] },
        { cmd: "python", prefixArgs: [] },
        { cmd: "py", prefixArgs: ["-3"] },
      ];

  for (const candidate of candidates) {
    try {
      await execFileAsync(candidate.cmd, [...candidate.prefixArgs, "--version"], { timeout: 5_000 });
      return candidate;
    } catch {
      // Try next candidate
    }
  }
  throw new Error("Python 3.10+ executable not found. Set PYTHON_BIN in .env or ensure python3/python is on PATH.");
}

async function executePythonPipeline(exchange: string = "ALL"): Promise<{ report: unknown; log: string }> {
  if (!ALLOWED_EXCHANGES.has(exchange)) {
    throw new Error("Invalid exchange parameter");
  }
  if (activeRunPromise) {
    return activeRunPromise;
  }

  activeRunPromise = (async () => {
    try {
      const { cmd, prefixArgs } = await resolvePythonBinary();
      const { stdout, stderr } = await execFileAsync(
        cmd,
        [...prefixArgs, PIPELINE_SCRIPT, "--exchange", exchange, "--output", REPORT_PATH],
        {
          cwd: __dirname,
          timeout: 120_000,
          env: process.env,
        }
      );
      const raw = fs.readFileSync(REPORT_PATH, "utf-8");
      const report = JSON.parse(raw);
      return { report, log: `${stdout}${stderr ? `\n${stderr}` : ""}`.trim() };
    } finally {
      activeRunPromise = null;
    }
  })();

  return activeRunPromise;
}

function escapeCsvText(value: unknown): string {
  const s = String(value ?? "");
  const safe = /^[=+\-@]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      integrations: {
        apifyConfigured: Boolean(process.env.APIFY_API_TOKEN?.trim()),
        exaConfigured: Boolean(process.env.EXA_API_KEY?.trim()),
      },
      reportExists: fs.existsSync(REPORT_PATH),
    });
  });

  app.get("/api/report", async (_req, res) => {
    try {
      if (!fs.existsSync(REPORT_PATH)) {
        const result = await executePythonPipeline("ALL");
        res.json(result.report);
        return;
      }
      const raw = fs.readFileSync(REPORT_PATH, "utf-8");
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load pipeline report";
      res.status(500).json({ error: msg });
    }
  });

  app.post("/api/pipeline/run", async (req, res) => {
    const requested = typeof req.body?.exchange === "string" ? req.body.exchange.toUpperCase() : "ALL";
    if (!ALLOWED_EXCHANGES.has(requested)) {
      res.status(400).json({ error: "exchange must be ALL, HKEX, or KRX" });
      return;
    }
    try {
      const result = await executePythonPipeline(requested);
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Python pipeline execution failed";
      res.status(500).json({ error: msg });
    }
  });

  app.get("/api/pipeline/source/:filename", (req, res) => {
    const filename = req.params.filename;
    if (!ALLOWED_PIPELINE_FILES.has(filename)) {
      res.status(404).json({ error: "Pipeline module not found" });
      return;
    }
    const resolved = path.resolve(PIPELINE_DIR, filename);
    if (!resolved.startsWith(PIPELINE_DIR + path.sep)) {
      res.status(403).json({ error: "Forbidden path" });
      return;
    }
    const content = fs.readFileSync(resolved, "utf-8");
    res.json({ filename, content });
  });

  app.get("/api/export/csv", (_req, res) => {
    try {
      if (!fs.existsSync(REPORT_PATH)) {
        res.status(404).json({ error: "No pipeline report available yet" });
        return;
      }
      const report = JSON.parse(fs.readFileSync(REPORT_PATH, "utf-8")) as {
        assets?: Array<Record<string, any>>;
      };
      const assets = report.assets ?? [];
      const headers = [
        "Exchange",
        "Ticker",
        "Asset Name",
        "Currency",
        "Current Price",
        "Daily Change %",
        "Social Mentions (10d)",
        "Composite Sentiment",
        "Sentiment Direction",
        "Signal Position",
        "Support S1",
        "Resistance R1",
        "Predicted Price (n+1)",
        "Predicted Return %",
        "OOS Hit Rate %",
        "OOS RMSE %",
        "OOS IC",
      ];
      const rows = assets.map((a) => [
        a.exchange,
        a.ticker,
        a.name,
        a.currency,
        a.current_price,
        a.daily_change_pct,
        a.sentiment?.total_mentions_10d,
        a.sentiment?.composite_sentiment,
        a.sentiment?.sentiment_direction,
        a.prediction?.position_plan?.position,
        a.levels?.support_1,
        a.levels?.resistance_1,
        a.prediction?.predicted_price_n1,
        a.prediction?.predicted_return_n1_pct,
        a.validation?.directional_accuracy_pct,
        a.validation?.rmse_pct,
        a.validation?.information_coefficient,
      ]);

      const csv = [headers, ...rows]
        .map((row) => row.map((cell) => escapeCsvText(cell)).join(","))
        .join("\n");

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="asiaquant_sentiment_report.csv"');
      res.send(csv);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "CSV export failed";
      res.status(500).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.resolve(distDir, "index.html"));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`AsiaQuant Sentiment server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error("Server boot error:", err);
  process.exit(1);
});

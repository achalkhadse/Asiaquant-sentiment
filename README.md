# AsiaQuant Sentiment

**A Multi-Source Quantitative Sentiment Analysis and Stock Forecasting Platform for Asian Equity Markets**

AsiaQuant Sentiment is a quantitative research platform built to explore how market sentiment, financial news, social activity, and historical price movements relate to short-term equity performance.

The project focuses on two major Asian equity markets: the Hong Kong Stock Exchange (HKEX) and the Korea Exchange (KRX). It brings together market data, retail investor discussions, financial news, and technical indicators in one research environment.

The application uses a Python-based data processing and forecasting pipeline, supported by an Express backend and a React + TypeScript dashboard. Its forecasting component uses Ridge Regression with an expanding-window walk-forward validation approach to estimate next-session closing prices.

The goal is to make multiple sources of market information easier to examine, compare, and validate through a single interface.

---

## Project Overview

Following Asian equity markets often involves looking at several different sources of information. Price movements, retail investor discussions, company-related news, and market indicators are usually available through separate platforms.

AsiaQuant Sentiment brings these sources together and organizes them into an integrated research workflow.

The system currently covers 10 selected equities across HKEX and KRX. It processes historical market data, collects available social and news information, calculates sentiment indicators, and generates next-session forecasts.

Rather than relying on sentiment alone, the pipeline combines sentiment features with historical market information and technical indicators.

### Supported Markets

**Hong Kong Stock Exchange (HKEX)**

| Ticker | Company |
|---|---|
| 0700.HK | Tencent |
| 9988.HK | Alibaba |
| 3690.HK | Meituan |
| 1810.HK | Xiaomi |
| 1211.HK | BYD |

**Korea Exchange (KRX)**

| Ticker | Company |
|---|---|
| 005930.KS | Samsung Electronics |
| 000660.KS | SK Hynix |
| 035420.KS | NAVER |
| 035720.KS | Kakao |
| 005380.KS | Hyundai Motor |

---

## What the Platform Does

### 1. Market Data Collection

The pipeline retrieves historical OHLCV (Open, High, Low, Close, Volume) information for the selected equities.

Market data is used as the foundation for the forecasting process. It also supports the calculation of technical indicators, price levels, and historical performance metrics.

### 2. Social Sentiment Collection

The application collects publicly available investor discussions from multiple sources.

The current integrations include:

- LIHKG Finance.
- Futu / Moomoo Community.
- Naver Finance discussion boards.
- Public Telegram channels.
- Blind-related discussions where accessible.

Apify is used for supported social data collection. When external integrations are unavailable, the pipeline can use its alternative data sources and fallback processing paths.

### 3. Financial News Integration

The project uses Exa neural search to retrieve relevant financial news associated with tracked companies.

News collection uses a rolling 10-day research window.

When Exa is unavailable, the pipeline can fall back to:

- Yahoo Finance Search.
- Google News RSS.

This allows the research workflow to continue without depending entirely on one news provider.

### 4. Multilingual Sentiment Analysis

One of the main components of AsiaQuant Sentiment is its multilingual financial sentiment engine.

The system is designed to process market-related discussions in:

- English.
- Traditional Chinese and Cantonese.
- Korean.

Financial expressions are evaluated using language-specific market sentiment lexicons.

The sentiment calculation also considers available engagement information, including likes, reposts, views, and author reach.

The resulting sentiment indicators are used alongside market data rather than being treated as independent trading signals.

### 5. Market-Time Alignment

Data collected from different exchanges and platforms does not necessarily follow the same timezone or publishing schedule.

To address this, the pipeline converts timestamps into UTC and aligns information with the relevant exchange's trading schedule.

Information published after the applicable market close is assigned to the following trading session for feature aggregation.

This is particularly important during model training and validation because information that was unavailable at the time of a historical prediction should not be used to generate that prediction.

### 6. Technical Analysis

The pipeline calculates several commonly used technical indicators and price levels.

These include:

- RSI (14).
- ATR (14).
- EMA (5 and 20).
- Classical Pivot Points.
- 20-day Swing Support and Resistance.
- Support levels S1 and S2.
- Resistance levels R1 and R2.

The calculated indicators are used to provide additional context around price movements and the generated forecasts.

The dashboard also presents directional position plans:

- LONG
- SHORT
- FLAT

These are research outputs, not automatically executed trades.

---

## Forecasting Methodology

AsiaQuant Sentiment uses Ridge Regression to estimate next-session closing prices.

The model uses an expanding-window walk-forward approach rather than randomly splitting historical observations into training and testing sets.

For each validation step, the model is trained using the available historical observations and evaluated against the next unseen observation.

The training window expands as additional observations become available.

**Current model configuration:**

- Algorithm: Ridge Regression.
- Regularization: L2.
- Alpha: 4.5.
- Validation: Expanding-window walk-forward.
- Prediction target: Next-session closing price (n+1).

### Model Evaluation

The application reports multiple metrics to help examine model performance:

- Directional Accuracy: Measures how frequently the predicted direction matches the observed direction.
- RMSE: Measures the root mean squared prediction error.
- MAE: Measures the average absolute prediction error.
- Information Coefficient: Measures the relationship between predicted and actual returns.
- Sharpe Ratio: Provides a risk-adjusted performance measure.
- Strategy Equity: Tracks the simulated strategy performance against a Buy & Hold reference.

Out-of-sample results are presented separately from model training information so that performance can be examined without confusing fitted results with unseen observations.

---

## Application Architecture

The project uses a modular architecture that separates data collection, processing, forecasting, API handling, and dashboard presentation.

```text
asiaquant-sentiment/
│
├── pipeline/
│   ├── config.py
│   ├── market_data.py
│   ├── apify_scraper.py
│   ├── exa_news.py
│   ├── sentiment_engine.py
│   ├── predictor.py
│   ├── run_pipeline.py
│   └── requirements.txt
│
├── src/
│   ├── components/
│   │   ├── AssetInspectorPanel.tsx
│   │   ├── ExchangeVisualMatrix.tsx
│   │   ├── PipelineArchitectureView.tsx
│   │   ├── PricePredictionChart.tsx
│   │   └── ValidationAuditView.tsx
│   │
│   ├── types/
│   ├── utils/
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
│
├── data/
│   └── pipeline_report.json
│
├── public/
├── server.ts
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── .env.example
├── .gitignore
└── README.md
```

### Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript |
| Styling | Tailwind CSS |
| Development Server | Vite |
| Backend | Node.js, Express |
| Data Processing | Python 3.10+ |
| Forecasting | Ridge Regression |
| Market Data | Yahoo Finance feeds |
| Social Data | Apify, public sources |
| Financial News | Exa, Yahoo Finance, Google News RSS |
| Data Exchange | JSON, CSV |
| Version Control | Git, GitHub |

---

## Getting Started

You can run AsiaQuant Sentiment locally without requiring a Google AI Studio deployment.

### Prerequisites

Install the following before starting:

- Node.js 20 or newer (Node.js 22+ recommended).
- npm.
- Python 3.10 or newer.
- Git.

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/asiaquant-sentiment.git

cd asiaquant-sentiment
```

### 2. Install Node Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a local environment file using the example configuration.

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
```

**macOS / Linux:**

```bash
cp .env.example .env
```

Add your credentials to `.env`:

```env
PORT=3000
NODE_ENV=development

APIFY_API_TOKEN=
EXA_API_KEY=

PYTHON_BIN=
```

API credentials are optional for running the application with its available fallback sources. Add the relevant credentials when you want to enable the corresponding external integrations.

Keep `.env` private. Never commit actual credentials to GitHub.

### 4. Run the Python Pipeline

You can test the data pipeline independently.

**Windows:**

```powershell
python pipeline/run_pipeline.py
```

**macOS / Linux:**

```bash
python3 pipeline/run_pipeline.py
```

The pipeline generates its output report under:

```text
data/pipeline_report.json
```

### 5. Start the Application

Run the development server:

```bash
npm run dev
```

Open the application in your browser:

```text
http://localhost:3000
```

### 6. Production Build

To create a production build:

```bash
npm run build
```

Start the production server:

```bash
npm start
```

Make sure the Python runtime and required environment variables are also configured in the deployment environment.

---

## Backend API

The Express server connects the React dashboard with the Python processing pipeline.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Checks server availability and integration configuration. |
| GET | `/api/report` | Retrieves the latest generated research report. |
| POST | `/api/pipeline/run` | Runs the pipeline for ALL, HKEX, or KRX. |
| GET | `/api/pipeline/source/:filename` | Provides allowlisted pipeline source inspection. |
| GET | `/api/export/csv` | Exports the available asset report as CSV. |

The pipeline execution endpoint accepts an exchange parameter:

```json
{
  "exchange": "HKEX"
}
```

Supported values:

- `ALL`
- `HKEX`
- `KRX`

The server validates the requested exchange before starting the Python process.

**Deployment note:** The source inspection endpoint is intended for controlled development use. Disable or remove it before deploying a public production instance.

---

## Security and Data Handling

API credentials are stored in local environment variables and accessed by the backend and Python processing components.

The application uses the following practices:

- API credentials are excluded from version control.
- Python subprocess execution uses `execFile` rather than shell-based command construction.
- Exchange parameters are validated against an allowlist.
- Pipeline output is exchanged through structured JSON reports.
- Generated CSV files are produced from the available research report.

For public deployment, additional protections such as authentication, rate limiting, restricted administrative access, and production error handling should be configured.

---

## Current Scope and Limitations

AsiaQuant Sentiment is an experimental quantitative research project.

Its current scope is limited to 10 selected equities across HKEX and KRX. Data availability depends on the relevant external providers, access permissions, source reliability, and network availability.

Social sentiment is not a complete representation of market participation. Public discussions can contain noise, duplicated information, promotional content, and incomplete engagement data.

Forecasts are statistical estimates based on available historical observations and selected features. They should not be interpreted as guaranteed future prices.

The reported validation metrics describe the evaluated historical dataset and do not establish future profitability.

---

## Project Direction

The project is being developed as an independent research terminal, with an emphasis on transparent data processing, understandable model evaluation, and a modular architecture.

Potential areas for further development include:

- Additional Asian equity exchanges.
- More financial news and social data providers.
- Improved multilingual financial NLP.
- Additional forecasting models for comparative evaluation.
- Historical backtesting and portfolio-level analysis.
- More detailed model monitoring and data-quality reporting.
- Secure deployment with user authentication.

---

## Disclaimer

AsiaQuant Sentiment is intended for educational, research, and quantitative analysis purposes only.

It does not provide personalized investment advice, guarantee market predictions, or execute live trades. Historical model performance does not guarantee future results.

Users should independently verify market information and consider the risks involved before making financial decisions.

---

**Built as an independent quantitative research and software engineering project.**
# personalportfolio

A **dynamic, real-time market-insight system** that integrates live news, stock prices, congressional trades, and AI-powered portfolio recommendations.

---

## Architecture

The codebase is organised into four independent modules:

```
src/
├── data-collection/    # APIs & scrapers
│   ├── apiClient.js    – Shared Anthropic AI HTTP client (API-key aware)
│   ├── marketApi.js    – Stock prices, indices, congress trades, dark-pool flow
│   ├── newsApi.js      – Live news across AI/tech, logistics, energy, finance
│   ├── industryApi.js  – Freight rates, energy commodities, macro indicators
│   └── index.js        – Public barrel export
│
├── data-processing/    # Analysis & matching
│   ├── analyzer.js     – Sentiment scoring, ticker extraction, news analysis
│   ├── matcher.js      – Ripple-effect matching engine (cross-sector impact graph)
│   └── index.js
│
├── insights/           # Recommendations & approval
│   ├── recommendationEngine.js – Rule-based + AI-powered portfolio suggestions
│   ├── approvalQueue.js        – Manual approval system for dynamic updates
│   └── index.js
│
└── visualization/      # React UI helpers
    ├── usePortfolioData.js     – Data-pipeline hook (fetch → analyse → recommend)
    ├── RecommendationsPanel.jsx – Reusable recommendations UI component
    └── index.js
```

The two main application files consume these modules:

| File | Description |
|---|---|
| `insight-social.jsx` | Desktop social-network-style market dashboard |
| `insight-mobile.jsx` | Mobile-optimised version of the same dashboard |

---

## Features

### 1 · Live News & Event Integration
- Fetches breaking headlines across **AI/tech, logistics, energy/oil, finance, and congress** verticals via the Anthropic Claude API (web search tool).
- Optional direct News API fallback (`NEWS_API_KEY`).

### 2 · Data Aggregation
- Stock prices for 20 portfolio tickers (batched).
- Major market indices (S&P 500, DOW, NASDAQ, VIX, BTC, Gold, Crude Oil).
- Congressional STOCK Act filings.
- Dark-pool prints and unusual institutional options flow.
- Freight/logistics indicators, energy commodity prices, and macro-financial metrics.

### 3 · Real-Time Analysis Module (`src/data-processing/`)
- **Sentiment scoring** – keyword-weighted bullish/bearish score (−1 → +1).
- **Ticker extraction** – direct mentions + keyword-to-ticker inference.
- **Ripple-effect matcher** – directed impact graph maps industry events to portfolio sectors (e.g. oil spike → data-centre margin compression → AI Infra negative).
- **Portfolio exposure summary** – weighted sector & ticker aggregations.

### 4 · Dynamic Portfolio Updates + Approval System
- `generateRuleBasedRecommendations()` produces BUY / WATCH / HOLD / SELL signals from live data.
- `generateAIRecommendations()` calls Claude for forward-looking AI-augmented suggestions.
- `approvalQueue.js` stages recommendations for human review before they appear in the portfolio.

### 5 · Recommendation Engine (`src/insights/`)
- Composite score from: news sentiment, ripple effects, price momentum, congressional activity.
- Configurable signal weights.
- AI-tier fallback to rule-based output when API is unavailable.

### 6 · Insights Panel (UI)
Both `insight-social.jsx` and `insight-mobile.jsx` now include an **Insights** tab/view powered by `RecommendationsPanel.jsx`.

### 7 · Security Enhancements
- **API key is never hard-coded** – resolved from `process.env.ANTHROPIC_API_KEY` (Node) or `import.meta.env.VITE_ANTHROPIC_API_KEY` (browser build).
- Copy `.env.example` → `.env` and fill in your keys.
- All external calls use HTTPS.

---

## Quick Start

```bash
# 1. Copy environment template
cp .env.example .env
# Edit .env and set ANTHROPIC_API_KEY

# 2. Install dependencies
npm install

# 3. Run tests
npm test
```

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | **Yes** | Powers AI search & recommendations |
| `NEWS_API_KEY` | No | Direct News API fallback |
| `ALPHA_VANTAGE_API_KEY` | No | Alternative price feed |
| `REFRESH_INTERVAL_MS` | No | Auto-refresh interval (default 300 000 ms) |

---

## Testing

```bash
npm test
```

70 unit tests covering:
- `parseJsonFromText` (JSON extraction utility)
- Market data constants integrity
- Sentiment scoring & ticker extraction
- Ripple-effect detection & mapping
- Portfolio exposure computation
- Approval queue (enqueue / approve / reject / drain)
- Rule-based recommendation generation

---

## Disclaimer
Not financial advice. Data is fetched via AI web search and may be delayed or approximate. Congressional trade data sourced from public STOCK Act filings. Always verify with your broker before acting on any information presented here.

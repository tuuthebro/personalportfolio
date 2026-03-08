/**
 * portfolio-app.jsx
 *
 * Main Portfolio Application - A comprehensive investment tracking dashboard
 * that displays real-time market data, stock prices, news, congressional trades,
 * and AI-powered portfolio recommendations.
 *
 * Features:
 * - Live stock prices for tracked portfolio tickers
 * - Major market indices (S&P 500, DOW, NASDAQ, etc.)
 * - Breaking financial news with sentiment analysis
 * - Congressional stock trade tracking (STOCK Act)
 * - Dark pool / institutional flow monitoring
 * - AI-powered investment recommendations
 */

import { useState, useEffect, useCallback, useRef } from "react";

/* ─── Module imports ─── */
import { aiSearch } from "./src/data-collection/apiClient.js";
import {
  DEFAULT_TICKERS,
  TICKER_NAMES,
  TICKER_SECTORS,
  SECTOR_COLORS,
} from "./src/data-collection/marketApi.js";
import { generateRuleBasedRecommendations } from "./src/insights/recommendationEngine.js";
import RecommendationsPanel from "./src/visualization/RecommendationsPanel.jsx";

/* ─── Constants ─── */
const REFRESH_INTERVAL_MS = 300_000; // 5 minutes

export default function PortfolioApp() {
  /* ─── State Management ─── */
  const [activeTab, setActiveTab] = useState("portfolio");
  const [stocks, setStocks] = useState({});
  const [indices, setIndices] = useState([]);
  const [news, setNews] = useState([]);
  const [congressTrades, setCongressTrades] = useState([]);
  const [darkPool, setDarkPool] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState({});
  const [lastRefresh, setLastRefresh] = useState(null);
  const [selectedTicker, setSelectedTicker] = useState(null);

  /* ─── Helpers ─── */
  const isLoading = Object.values(loading).some(Boolean);
  const formatNumber = (n, decimals = 2) =>
    n != null
      ? Number(n).toLocaleString(undefined, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      : "—";

  const formatPercent = (n) =>
    n != null ? `${n >= 0 ? "+" : ""}${formatNumber(n)}%` : "—";

  /* ─── Data Loaders ─── */
  const loadPrices = useCallback(async () => {
    setLoading((l) => ({ ...l, prices: true }));
    const batches = [];
    for (let i = 0; i < DEFAULT_TICKERS.length; i += 10) {
      batches.push(DEFAULT_TICKERS.slice(i, i + 10));
    }

    const allStocks = {};
    for (const batch of batches) {
      const data = await aiSearch(
        `Return ONLY JSON array. Each: {"ticker":"XXX","price":123.45,"change":-1.23,"changePct":-0.98,"volume":"12M","marketCap":"1.2T","high":125,"low":121}. Real data. No text.`,
        `Current stock prices: ${batch.join(", ")}`
      );
      if (Array.isArray(data)) {
        data.forEach((s) => {
          allStocks[s.ticker] = s;
        });
      }
    }

    setStocks(allStocks);
    setLoading((l) => ({ ...l, prices: false }));
    setLastRefresh(new Date());
  }, []);

  const loadIndices = useCallback(async () => {
    setLoading((l) => ({ ...l, indices: true }));
    const data = await aiSearch(
      `Return ONLY JSON array. Each: {"symbol":"^GSPC","name":"S&P 500","price":5800,"changePct":0.21}. No text.`,
      `Current: S&P 500, DOW, NASDAQ, Russell 2000, VIX, Bitcoin USD`
    );
    if (Array.isArray(data)) {
      setIndices(data);
    }
    setLoading((l) => ({ ...l, indices: false }));
  }, []);

  const loadNews = useCallback(async () => {
    setLoading((l) => ({ ...l, news: true }));
    const data = await aiSearch(
      `Return ONLY JSON array of 10 items. Each: {"headline":"...","source":"...","time":"2h ago","tickers":["NVDA"],"sentiment":"bullish","summary":"One line"}. AI, storage, nuclear, congress. No text.`,
      `Latest market-moving financial news today for AI stocks, memory shortage, nuclear energy, congressional stock trades`
    );
    if (Array.isArray(data)) {
      setNews(data);
    }
    setLoading((l) => ({ ...l, news: false }));
  }, []);

  const loadCongressTrades = useCallback(async () => {
    setLoading((l) => ({ ...l, congress: true }));
    const data = await aiSearch(
      `Return ONLY JSON array of 10 recent congressional stock trades. Each: {"politician":"Name","party":"D","chamber":"House","ticker":"NVDA","action":"Purchase","amount":"$50K-$100K","date":"2026-02-15","company":"NVIDIA Corp"}. Real STOCK Act data. No text.`,
      `Most recent congressional stock trades 2026`
    );
    if (Array.isArray(data)) {
      setCongressTrades(data);
    }
    setLoading((l) => ({ ...l, congress: false }));
  }, []);

  const loadDarkPool = useCallback(async () => {
    setLoading((l) => ({ ...l, darkpool: true }));
    const data = await aiSearch(
      `Return ONLY JSON array of 8 dark pool prints. Each: {"ticker":"NVDA","size":"2.5M shares","price":950.25,"premium":"+1.2%","time":"10:32 ET","value":"$2.4B"}. No text.`,
      `Recent dark pool prints and unusual institutional options activity for: ${DEFAULT_TICKERS.slice(0, 10).join(", ")}`
    );
    if (Array.isArray(data)) {
      setDarkPool(data);
    }
    setLoading((l) => ({ ...l, darkpool: false }));
  }, []);

  const loadRecommendations = useCallback(() => {
    const recs = generateRuleBasedRecommendations({
      news,
      stocks,
      congressTrades,
      trackedTickers: DEFAULT_TICKERS,
    });
    setRecommendations(recs);
  }, [news, stocks, congressTrades]);

  /* ─── Master Refresh ─── */
  const refreshAll = useCallback(async () => {
    await Promise.all([
      loadPrices(),
      loadIndices(),
      loadNews(),
      loadCongressTrades(),
      loadDarkPool(),
    ]);
  }, [loadPrices, loadIndices, loadNews, loadCongressTrades, loadDarkPool]);

  /* ─── Effects ─── */
  useEffect(() => {
    refreshAll();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const interval = setInterval(refreshAll, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [refreshAll]);

  useEffect(() => {
    if (Object.keys(stocks).length > 0 || news.length > 0 || congressTrades.length > 0) {
      loadRecommendations();
    }
  }, [stocks, news, congressTrades, loadRecommendations]);

  /* ─── Tab Navigation ─── */
  const tabs = [
    { id: "portfolio", label: "Portfolio", icon: "📊" },
    { id: "news", label: "News", icon: "📰" },
    { id: "congress", label: "Congress", icon: "🏛️" },
    { id: "darkpool", label: "Dark Pool", icon: "🌊" },
    { id: "insights", label: "Insights", icon: "💡" },
  ];

  /* ─── Render ─── */
  return (
    <div style={styles.container}>
      {/* Header */}
      <header style={styles.header}>
        <div style={styles.logo}>
          <span style={styles.logoIcon}>◈</span>
          <span style={styles.logoText}>Portfolio Insights</span>
        </div>
        <div style={styles.headerRight}>
          {lastRefresh && (
            <span style={styles.lastUpdate}>
              Updated: {lastRefresh.toLocaleTimeString()}
            </span>
          )}
          <button
            onClick={refreshAll}
            disabled={isLoading}
            style={{
              ...styles.refreshBtn,
              opacity: isLoading ? 0.5 : 1,
            }}
          >
            {isLoading ? "⟳ Loading..." : "⟳ Refresh"}
          </button>
        </div>
      </header>

      {/* Market Indices Bar */}
      <div style={styles.indicesBar}>
        {indices.map((idx, i) => (
          <div key={i} style={styles.indexItem}>
            <span style={styles.indexName}>{idx.name || idx.symbol}</span>
            <span style={styles.indexPrice}>{formatNumber(idx.price)}</span>
            <span
              style={{
                ...styles.indexChange,
                color: idx.changePct >= 0 ? "#10b981" : "#ef4444",
              }}
            >
              {formatPercent(idx.changePct)}
            </span>
          </div>
        ))}
      </div>

      {/* Tab Navigation */}
      <nav style={styles.tabNav}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              ...styles.tabBtn,
              ...(activeTab === tab.id ? styles.tabBtnActive : {}),
            }}
          >
            <span style={styles.tabIcon}>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>

      {/* Main Content */}
      <main style={styles.main}>
        {/* Portfolio Tab */}
        {activeTab === "portfolio" && (
          <div style={styles.portfolioGrid}>
            {DEFAULT_TICKERS.map((ticker) => {
              const stock = stocks[ticker] || {};
              const sector = TICKER_SECTORS[ticker];
              const sectorColor = SECTOR_COLORS[sector] || "#818cf8";
              const hasPositiveChange = stock.changePct >= 0;

              return (
                <div
                  key={ticker}
                  style={{
                    ...styles.stockCard,
                    borderLeft: `3px solid ${sectorColor}`,
                  }}
                  onClick={() => setSelectedTicker(ticker === selectedTicker ? null : ticker)}
                >
                  <div style={styles.stockHeader}>
                    <span style={{ ...styles.stockTicker, color: sectorColor }}>
                      {ticker}
                    </span>
                    <span
                      style={{
                        ...styles.stockChange,
                        color: hasPositiveChange ? "#10b981" : "#ef4444",
                      }}
                    >
                      {formatPercent(stock.changePct)}
                    </span>
                  </div>
                  <div style={styles.stockName}>
                    {TICKER_NAMES[ticker] || ticker}
                  </div>
                  <div style={styles.stockPrice}>${formatNumber(stock.price)}</div>
                  <div style={styles.stockSector}>
                    <span
                      style={{
                        ...styles.sectorBadge,
                        backgroundColor: `${sectorColor}20`,
                        color: sectorColor,
                      }}
                    >
                      {sector}
                    </span>
                  </div>

                  {selectedTicker === ticker && (
                    <div style={styles.stockDetail}>
                      <div style={styles.detailRow}>
                        <span>High</span>
                        <span>${formatNumber(stock.high)}</span>
                      </div>
                      <div style={styles.detailRow}>
                        <span>Low</span>
                        <span>${formatNumber(stock.low)}</span>
                      </div>
                      <div style={styles.detailRow}>
                        <span>Volume</span>
                        <span>{stock.volume || "—"}</span>
                      </div>
                      <div style={styles.detailRow}>
                        <span>Market Cap</span>
                        <span>{stock.marketCap || "—"}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* News Tab */}
        {activeTab === "news" && (
          <div style={styles.newsList}>
            {news.map((item, i) => (
              <div key={i} style={styles.newsCard}>
                <div style={styles.newsHeader}>
                  <span style={styles.newsSource}>{item.source}</span>
                  <span style={styles.newsTime}>{item.time}</span>
                </div>
                <div style={styles.newsHeadline}>{item.headline}</div>
                {item.summary && (
                  <div style={styles.newsSummary}>{item.summary}</div>
                )}
                <div style={styles.newsFooter}>
                  {item.tickers?.map((t, ti) => (
                    <span key={ti} style={styles.tickerTag}>
                      ${t}
                    </span>
                  ))}
                  {item.sentiment && (
                    <span
                      style={{
                        ...styles.sentimentBadge,
                        backgroundColor:
                          item.sentiment === "bullish" ? "#10b98120" : "#ef444420",
                        color: item.sentiment === "bullish" ? "#10b981" : "#ef4444",
                      }}
                    >
                      {item.sentiment}
                    </span>
                  )}
                </div>
              </div>
            ))}
            {news.length === 0 && !loading.news && (
              <div style={styles.emptyState}>No news available. Click refresh to load.</div>
            )}
          </div>
        )}

        {/* Congress Tab */}
        {activeTab === "congress" && (
          <div style={styles.congressList}>
            <div style={styles.sectionHeader}>
              <span>Recent Congressional Stock Trades (STOCK Act)</span>
            </div>
            {congressTrades.map((trade, i) => (
              <div key={i} style={styles.congressCard}>
                <div style={styles.congressHeader}>
                  <div style={styles.politicianInfo}>
                    <span style={styles.politicianName}>{trade.politician}</span>
                    <span
                      style={{
                        ...styles.partyBadge,
                        backgroundColor: trade.party === "D" ? "#3b82f620" : "#ef444420",
                        color: trade.party === "D" ? "#3b82f6" : "#ef4444",
                      }}
                    >
                      {trade.party} - {trade.chamber}
                    </span>
                  </div>
                  <span style={styles.tradeDate}>{trade.date}</span>
                </div>
                <div style={styles.tradeInfo}>
                  <span
                    style={{
                      ...styles.tradeTicker,
                      color: SECTOR_COLORS[TICKER_SECTORS[trade.ticker]] || "#818cf8",
                    }}
                  >
                    {trade.ticker}
                  </span>
                  <span style={styles.tradeCompany}>{trade.company}</span>
                </div>
                <div style={styles.tradeFooter}>
                  <span
                    style={{
                      ...styles.actionBadge,
                      backgroundColor:
                        trade.action?.toLowerCase().includes("purchase")
                          ? "#10b98120"
                          : "#ef444420",
                      color: trade.action?.toLowerCase().includes("purchase")
                        ? "#10b981"
                        : "#ef4444",
                    }}
                  >
                    {trade.action}
                  </span>
                  <span style={styles.tradeAmount}>{trade.amount}</span>
                </div>
              </div>
            ))}
            {congressTrades.length === 0 && !loading.congress && (
              <div style={styles.emptyState}>
                No congressional trades available. Click refresh to load.
              </div>
            )}
          </div>
        )}

        {/* Dark Pool Tab */}
        {activeTab === "darkpool" && (
          <div style={styles.darkPoolList}>
            <div style={styles.sectionHeader}>
              <span>Dark Pool Prints & Institutional Flow</span>
            </div>
            {darkPool.map((print, i) => (
              <div key={i} style={styles.darkPoolCard}>
                <div style={styles.dpHeader}>
                  <span
                    style={{
                      ...styles.dpTicker,
                      color: SECTOR_COLORS[TICKER_SECTORS[print.ticker]] || "#818cf8",
                    }}
                  >
                    {print.ticker}
                  </span>
                  <span style={styles.dpTime}>{print.time}</span>
                </div>
                <div style={styles.dpMain}>
                  <span style={styles.dpSize}>{print.size}</span>
                  <span style={styles.dpPrice}>@ ${formatNumber(print.price)}</span>
                </div>
                <div style={styles.dpFooter}>
                  <span style={styles.dpValue}>{print.value}</span>
                  {print.premium && (
                    <span
                      style={{
                        ...styles.dpPremium,
                        color: print.premium.includes("+") ? "#10b981" : "#ef4444",
                      }}
                    >
                      {print.premium} vs market
                    </span>
                  )}
                </div>
              </div>
            ))}
            {darkPool.length === 0 && !loading.darkpool && (
              <div style={styles.emptyState}>
                No dark pool activity available. Click refresh to load.
              </div>
            )}
          </div>
        )}

        {/* Insights Tab */}
        {activeTab === "insights" && (
          <div style={styles.insightsContainer}>
            <RecommendationsPanel
              recommendations={recommendations}
              sectorColors={SECTOR_COLORS}
              title="Portfolio Recommendations"
            />
          </div>
        )}
      </main>

      {/* Footer */}
      <footer style={styles.footer}>
        <span>
          Portfolio Insights © {new Date().getFullYear()} • Not financial advice
        </span>
      </footer>
    </div>
  );
}

/* ─── Styles ─────────────────────────────────────────────────────────────────── */

const styles = {
  container: {
    minHeight: "100vh",
    backgroundColor: "#0a0a0f",
    color: "#e5e7eb",
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "16px 24px",
    borderBottom: "1px solid #1a1a2e",
    backgroundColor: "#0d0d14",
  },
  logo: {
    display: "flex",
    alignItems: "center",
    gap: 10,
  },
  logoIcon: {
    fontSize: 28,
    color: "#818cf8",
  },
  logoText: {
    fontSize: 20,
    fontWeight: 700,
    color: "#f3f4f6",
  },
  headerRight: {
    display: "flex",
    alignItems: "center",
    gap: 16,
  },
  lastUpdate: {
    fontSize: 12,
    color: "#6b7280",
  },
  refreshBtn: {
    padding: "8px 16px",
    backgroundColor: "#1e1e2e",
    border: "1px solid #2e2e3e",
    borderRadius: 8,
    color: "#a5b4fc",
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 600,
  },
  indicesBar: {
    display: "flex",
    gap: 24,
    padding: "12px 24px",
    backgroundColor: "#0d0d14",
    borderBottom: "1px solid #1a1a2e",
    overflowX: "auto",
  },
  indexItem: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    whiteSpace: "nowrap",
  },
  indexName: {
    fontSize: 11,
    color: "#6b7280",
    fontWeight: 600,
  },
  indexPrice: {
    fontSize: 13,
    color: "#e5e7eb",
    fontWeight: 700,
  },
  indexChange: {
    fontSize: 11,
    fontWeight: 600,
  },
  tabNav: {
    display: "flex",
    gap: 8,
    padding: "12px 24px",
    backgroundColor: "#0a0a0f",
    borderBottom: "1px solid #1a1a2e",
    overflowX: "auto",
  },
  tabBtn: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "10px 16px",
    backgroundColor: "transparent",
    border: "none",
    borderRadius: 8,
    color: "#6b7280",
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 600,
    transition: "all 0.15s",
  },
  tabBtnActive: {
    backgroundColor: "#1e1e2e",
    color: "#a5b4fc",
  },
  tabIcon: {
    fontSize: 16,
  },
  main: {
    padding: 24,
    minHeight: "calc(100vh - 240px)",
  },
  portfolioGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
    gap: 16,
  },
  stockCard: {
    backgroundColor: "#111118",
    borderRadius: 12,
    padding: 16,
    border: "1px solid #1a1a2e",
    cursor: "pointer",
    transition: "transform 0.15s, box-shadow 0.15s",
  },
  stockHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  stockTicker: {
    fontSize: 18,
    fontWeight: 800,
  },
  stockChange: {
    fontSize: 13,
    fontWeight: 700,
  },
  stockName: {
    fontSize: 11,
    color: "#6b7280",
    marginBottom: 8,
  },
  stockPrice: {
    fontSize: 22,
    fontWeight: 700,
    color: "#f3f4f6",
    marginBottom: 8,
  },
  stockSector: {
    marginTop: 4,
  },
  sectorBadge: {
    fontSize: 9,
    padding: "3px 8px",
    borderRadius: 4,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.5px",
  },
  stockDetail: {
    marginTop: 12,
    paddingTop: 12,
    borderTop: "1px solid #1a1a2e",
  },
  detailRow: {
    display: "flex",
    justifyContent: "space-between",
    fontSize: 11,
    color: "#9ca3af",
    marginBottom: 4,
  },
  newsList: {
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  newsCard: {
    backgroundColor: "#111118",
    borderRadius: 12,
    padding: 16,
    border: "1px solid #1a1a2e",
  },
  newsHeader: {
    display: "flex",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  newsSource: {
    fontSize: 11,
    color: "#a5b4fc",
    fontWeight: 600,
  },
  newsTime: {
    fontSize: 10,
    color: "#6b7280",
  },
  newsHeadline: {
    fontSize: 15,
    fontWeight: 600,
    color: "#f3f4f6",
    lineHeight: 1.4,
    marginBottom: 8,
  },
  newsSummary: {
    fontSize: 12,
    color: "#9ca3af",
    lineHeight: 1.5,
    marginBottom: 12,
  },
  newsFooter: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  tickerTag: {
    fontSize: 10,
    padding: "3px 8px",
    backgroundColor: "#1e1e2e",
    borderRadius: 4,
    color: "#a5b4fc",
    fontWeight: 600,
  },
  sentimentBadge: {
    fontSize: 10,
    padding: "3px 8px",
    borderRadius: 4,
    fontWeight: 600,
    textTransform: "capitalize",
  },
  sectionHeader: {
    fontSize: 14,
    fontWeight: 700,
    color: "#9ca3af",
    marginBottom: 16,
    textTransform: "uppercase",
    letterSpacing: "1px",
  },
  congressList: {
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  congressCard: {
    backgroundColor: "#111118",
    borderRadius: 12,
    padding: 16,
    border: "1px solid #1a1a2e",
  },
  congressHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  politicianInfo: {
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  politicianName: {
    fontSize: 15,
    fontWeight: 700,
    color: "#f3f4f6",
  },
  partyBadge: {
    fontSize: 10,
    padding: "3px 8px",
    borderRadius: 4,
    fontWeight: 600,
    width: "fit-content",
  },
  tradeDate: {
    fontSize: 11,
    color: "#6b7280",
  },
  tradeInfo: {
    marginBottom: 12,
  },
  tradeTicker: {
    fontSize: 18,
    fontWeight: 800,
    marginRight: 8,
  },
  tradeCompany: {
    fontSize: 12,
    color: "#9ca3af",
  },
  tradeFooter: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  actionBadge: {
    fontSize: 11,
    padding: "4px 10px",
    borderRadius: 4,
    fontWeight: 700,
    textTransform: "uppercase",
  },
  tradeAmount: {
    fontSize: 13,
    fontWeight: 600,
    color: "#a5b4fc",
  },
  darkPoolList: {
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  darkPoolCard: {
    backgroundColor: "#111118",
    borderRadius: 12,
    padding: 16,
    border: "1px solid #1a1a2e",
  },
  dpHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  dpTicker: {
    fontSize: 18,
    fontWeight: 800,
  },
  dpTime: {
    fontSize: 11,
    color: "#6b7280",
  },
  dpMain: {
    marginBottom: 8,
  },
  dpSize: {
    fontSize: 14,
    fontWeight: 600,
    color: "#f3f4f6",
    marginRight: 8,
  },
  dpPrice: {
    fontSize: 13,
    color: "#9ca3af",
  },
  dpFooter: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  dpValue: {
    fontSize: 13,
    fontWeight: 700,
    color: "#a5b4fc",
  },
  dpPremium: {
    fontSize: 11,
    fontWeight: 600,
  },
  insightsContainer: {
    maxWidth: 600,
  },
  emptyState: {
    padding: 40,
    textAlign: "center",
    color: "#6b7280",
    fontSize: 14,
  },
  footer: {
    padding: "16px 24px",
    borderTop: "1px solid #1a1a2e",
    textAlign: "center",
    fontSize: 11,
    color: "#4b5563",
  },
};

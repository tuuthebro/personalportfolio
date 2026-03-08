/**
 * src/visualization/usePortfolioData.js
 *
 * Custom React hook – Data pipeline for the portfolio visualizations.
 *
 * Orchestrates fetching from every data-collection module, feeds the results
 * through the data-processing pipeline, and exposes a clean state object
 * consumed by the insight-social and insight-mobile components.
 *
 * Key features
 * ───────────────
 * • Auto-refresh on a configurable interval (default 5 minutes)
 * • Generates rule-based recommendations from live data
 * • Queues AI recommendations through the approval system
 * • Exposes a `refreshAll()` helper for manual refresh
 */

import { useState, useEffect, useCallback, useRef } from "react";

import {
  fetchStockPrices,
  fetchMarketIndices,
  fetchCongressTrades,
  fetchDarkPoolActivity,
  fetchLiveNews,
  DEFAULT_TICKERS,
} from "../data-collection/index.js";

import { analyseNewsFeed, computePortfolioExposure } from "../data-processing/index.js";

import {
  generateRuleBasedRecommendations,
  generateAIRecommendations,
  enqueue,
} from "../insights/index.js";

/**
 * @typedef {object} PortfolioState
 * @property {Record<string, object>} stocks
 * @property {object[]}               indices
 * @property {object[]}               news
 * @property {object[]}               analysedNews
 * @property {object[]}               congressTrades
 * @property {object[]}               darkPool
 * @property {object[]}               recommendations
 * @property {object}                 exposure         - Portfolio exposure summary
 * @property {Record<string,boolean>} loading
 * @property {Date|null}              lastRefresh
 * @property {()=>void}              refreshAll
 */

/**
 * @param {object}   [opts]
 * @param {string[]} [opts.tickers]          - Tickers to track
 * @param {number}   [opts.refreshIntervalMs] - Auto-refresh interval in ms (0 = disabled)
 * @param {boolean}  [opts.useAIRecs]        - Enable AI recommendation tier (default false)
 * @returns {PortfolioState}
 */
export function usePortfolioData({
  tickers = DEFAULT_TICKERS,
  refreshIntervalMs = 300_000,
  useAIRecs = false,
} = {}) {
  const [stocks,        setStocks]        = useState({});
  const [indices,       setIndices]       = useState([]);
  const [news,          setNews]          = useState([]);
  const [analysedNews,  setAnalysedNews]  = useState([]);
  const [congressTrades,setCongressTrades]= useState([]);
  const [darkPool,      setDarkPool]      = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [exposure,      setExposure]      = useState({});
  const [loading,       setLoading]       = useState({});
  const [lastRefresh,   setLastRefresh]   = useState(null);

  const tickersRef = useRef(tickers);
  tickersRef.current = tickers;

  /* ─── Individual loaders ─────────────────────────────────────────────── */

  const loadPrices = useCallback(async () => {
    setLoading((l) => ({ ...l, prices: true }));
    const data = await fetchStockPrices(tickersRef.current);
    setStocks(data);
    setLoading((l) => ({ ...l, prices: false }));
  }, []);

  const loadIndices = useCallback(async () => {
    setLoading((l) => ({ ...l, indices: true }));
    const data = await fetchMarketIndices();
    setIndices(data);
    setLoading((l) => ({ ...l, indices: false }));
  }, []);

  const loadNews = useCallback(async () => {
    setLoading((l) => ({ ...l, news: true }));
    const raw = await fetchLiveNews();
    if (raw.length > 0) {
      setNews(raw);
      const analysed = analyseNewsFeed(raw, tickersRef.current);
      setAnalysedNews(analysed);
    }
    setLoading((l) => ({ ...l, news: false }));
  }, []);

  const loadCongress = useCallback(async () => {
    setLoading((l) => ({ ...l, congress: true }));
    const data = await fetchCongressTrades();
    setCongressTrades(data);
    setLoading((l) => ({ ...l, congress: false }));
  }, []);

  const loadDarkPool = useCallback(async () => {
    setLoading((l) => ({ ...l, darkpool: true }));
    const data = await fetchDarkPoolActivity(tickersRef.current);
    setDarkPool(data);
    setLoading((l) => ({ ...l, darkpool: false }));
  }, []);

  /* ─── Recommendation pipeline ────────────────────────────────────────── */

  const runRecommendations = useCallback(
    async (currentStocks, currentNews, currentCongress) => {
      setLoading((l) => ({ ...l, recommendations: true }));

      const params = {
        news:           currentNews,
        stocks:         currentStocks,
        congressTrades: currentCongress,
        trackedTickers: tickersRef.current,
      };

      let recs;
      if (useAIRecs) {
        recs = await generateAIRecommendations(params);
        /* Stage top recommendations through the approval queue */
        recs.slice(0, 3).forEach((r) =>
          enqueue({ type: "recommendation", payload: r, source: "ai" })
        );
      } else {
        recs = generateRuleBasedRecommendations(params);
      }

      setRecommendations(recs);
      setLoading((l) => ({ ...l, recommendations: false }));
    },
    [useAIRecs]
  );

  /* ─── Master refresh ─────────────────────────────────────────────────── */

  const refreshAll = useCallback(async () => {
    const [newStocks, , rawNews, congress] = await Promise.all([
      fetchStockPrices(tickersRef.current),
      fetchMarketIndices().then(setIndices),
      fetchLiveNews(),
      fetchCongressTrades(),
    ]);

    setStocks(newStocks);
    if (rawNews.length > 0) {
      setNews(rawNews);
      const analysed = analyseNewsFeed(rawNews, tickersRef.current);
      setAnalysedNews(analysed);
      setExposure(computePortfolioExposure(analysed));
    }
    setCongressTrades(congress);

    await Promise.all([
      fetchDarkPoolActivity(tickersRef.current).then(setDarkPool),
      runRecommendations(newStocks, rawNews, congress),
    ]);

    setLastRefresh(new Date());
  }, [runRecommendations]);

  /* ─── Initial load ───────────────────────────────────────────────────── */

  useEffect(() => {
    refreshAll();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ─── Auto-refresh ───────────────────────────────────────────────────── */

  useEffect(() => {
    if (!refreshIntervalMs) return;
    const id = setInterval(refreshAll, refreshIntervalMs);
    return () => clearInterval(id);
  }, [refreshAll, refreshIntervalMs]);

  /* ─── Recompute exposure whenever news changes ───────────────────────── */

  useEffect(() => {
    if (analysedNews.length > 0) {
      setExposure(computePortfolioExposure(analysedNews));
    }
  }, [analysedNews]);

  return {
    stocks,
    indices,
    news,
    analysedNews,
    congressTrades,
    darkPool,
    recommendations,
    exposure,
    loading,
    lastRefresh,
    refreshAll,
  };
}

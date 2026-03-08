import { useState, useEffect, useCallback, useRef } from "react";

/* ─── API ─── */
async function aiSearch(sys, msg) {
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: 1000, system: sys,
        messages: [{ role: "user", content: msg }],
        tools: [{ type: "web_search_20250305", name: "web_search" }] }),
    });
    const d = await r.json();
    const txt = d.content?.filter(b => b.type === "text").map(b => b.text).join("") || "";
    const c = txt.replace(/```json|```/g, "").trim();
    const s = c.indexOf("["), e = c.lastIndexOf("]");
    if (s !== -1 && e !== -1) return JSON.parse(c.substring(s, e + 1));
    const os = c.indexOf("{"), oe = c.lastIndexOf("}");
    if (os !== -1 && oe !== -1) return JSON.parse(c.substring(os, oe + 1));
    return null;
  } catch (e) { console.error(e); return null; }
}

const TK = ["NVDA","GOOGL","META","AMZN","AAPL","TEM","SNDK","WDC","STX","MU","PSTG","CEG","GEV","VST","CCJ","NEE","AVGO","ETN","V","UBER"];
const NM = {NVDA:"NVIDIA",GOOGL:"Alphabet",META:"Meta",AMZN:"Amazon",AAPL:"Apple",TEM:"Tempus AI",SNDK:"SanDisk",WDC:"Western Digital",STX:"Seagate",MU:"Micron",PSTG:"Pure Storage",CEG:"Constellation",GEV:"GE Vernova",VST:"Vistra",CCJ:"Cameco",NEE:"NextEra",AVGO:"Broadcom",ETN:"Eaton",V:"Visa",UBER:"Uber"};
const SC = {NVDA:"AI",GOOGL:"AI",META:"AI",AMZN:"AI",AAPL:"Pick",TEM:"AI",SNDK:"Mem",WDC:"Mem",STX:"Mem",MU:"Mem",PSTG:"Mem",CEG:"Pwr",GEV:"Pwr",VST:"Pwr",CCJ:"Pwr",NEE:"Pwr",AVGO:"Gov",ETN:"Gov",V:"Pick",UBER:"Pick"};
const SFL = {NVDA:"AI Infra",GOOGL:"AI Infra",META:"AI Infra",AMZN:"AI Infra",AAPL:"Super Pick",TEM:"AI Infra",SNDK:"Storage",WDC:"Storage",STX:"Storage",MU:"Storage",PSTG:"Storage",CEG:"Power",GEV:"Power",VST:"Power",CCJ:"Power",NEE:"Power",AVGO:"Congress",ETN:"Congress",V:"Super Pick",UBER:"Super Pick"};
const CC = {AI:"#a78bfa",Mem:"#22d3ee",Pwr:"#fbbf24",Pick:"#34d399",Gov:"#fb7185"};
const CFL = {"AI Infra":"#a78bfa",Storage:"#22d3ee",Power:"#fbbf24","Super Pick":"#34d399",Congress:"#fb7185"};

export default function App() {
  const [tab, setTab] = useState("feed");
  const [stocks, setStocks] = useState({});
  const [indices, setIndices] = useState([]);
  const [news, setNews] = useState([]);
  const [congress, setCongress] = useState([]);
  const [darkPool, setDarkPool] = useState([]);
  const [posts, setPosts] = useState([]);
  const [newPost, setNewPost] = useState("");
  const [postTag, setPostTag] = useState("");
  const [loading, setLoading] = useState({});
  const [lastRefresh, setLastRefresh] = useState(null);
  const [liked, setLiked] = useState({});
  const [saved, setSaved] = useState({});
  const [commentOpen, setCommentOpen] = useState(null);
  const [commentText, setCommentText] = useState("");
  const [comments, setComments] = useState({});
  const [showCompose, setShowCompose] = useState(false);
  const [detailTicker, setDetailTicker] = useState(null);
  const [backdoorTab, setBackdoorTab] = useState("congress");
  const profile = { name: "Alpha Trader", handle: "@insightcapital", avatar: "◈" };

  const anyLoading = Object.values(loading).some(Boolean);
  const fmt = (n, d = 2) => n != null ? Number(n).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }) : "—";

  /* ─── LOADERS ─── */
  const loadPrices = useCallback(async () => {
    setLoading(l => ({ ...l, prices: true }));
    const batches = [];
    for (let i = 0; i < TK.length; i += 10) batches.push(TK.slice(i, i + 10));
    const all = {};
    for (const b of batches) {
      const d = await aiSearch(
        `Return ONLY JSON array. Each: {"ticker":"XXX","price":123.45,"change":-1.23,"changePct":-0.98,"volume":"12M","marketCap":"1.2T","high":125,"low":121}. Real data. No text.`,
        `Current stock prices: ${b.join(", ")}`
      );
      if (Array.isArray(d)) d.forEach(s => { all[s.ticker] = s; });
    }
    setStocks(all);
    setLoading(l => ({ ...l, prices: false }));
    setLastRefresh(new Date());
  }, []);

  const loadIndices = useCallback(async () => {
    const d = await aiSearch(
      `Return ONLY JSON array. Each: {"symbol":"^GSPC","name":"S&P 500","price":5800,"changePct":0.21}. No text.`,
      `Current: S&P 500, DOW, NASDAQ, Russell 2000, VIX, Bitcoin USD`
    );
    if (Array.isArray(d)) setIndices(d);
  }, []);

  const loadNews = useCallback(async () => {
    setLoading(l => ({ ...l, news: true }));
    const d = await aiSearch(
      `Return ONLY JSON array of 8 items. Each: {"headline":"...","source":"...","time":"2h ago","tickers":["NVDA"],"sentiment":"bullish","summary":"One line"}. AI, storage, nuclear, congress. No text.`,
      `Latest market-moving financial news today for AI stocks, memory shortage, nuclear energy, congressional stock trades`
    );
    if (Array.isArray(d)) {
      setNews(d);
      const ap = d.slice(0, 3).map((n, i) => ({
        id: `news-${Date.now()}-${i}`, author: { name: "Market Wire", handle: "@marketwire", avatar: "⚡" },
        content: n.headline + (n.summary ? `\n\n${n.summary}` : ""),
        tags: n.tickers || [], sentiment: n.sentiment, time: n.time || "now",
        likes: Math.floor(Math.random() * 200) + 20, reposts: Math.floor(Math.random() * 50),
        source: n.source, type: "news",
      }));
      setPosts(p => [...ap, ...p.filter(x => x.type !== "news")]);
    }
    setLoading(l => ({ ...l, news: false }));
  }, []);

  const loadCongress = useCallback(async () => {
    setLoading(l => ({ ...l, congress: true }));
    const d = await aiSearch(
      `Return ONLY JSON array of 10 recent congressional stock trades. Each: {"politician":"Name","party":"D","chamber":"House","ticker":"NVDA","action":"Purchase","amount":"$50K-$100K","date":"2026-02-15","company":"NVIDIA Corp"}. Real STOCK Act data. No text.`,
      `Most recent congressional stock trades 2026, Pelosi, Fields, McCaul, Mullin, Hickenlooper`
    );
    if (Array.isArray(d)) {
      setCongress(d);
      const cp = d.slice(0, 2).map((t, i) => ({
        id: `cong-${Date.now()}-${i}`, author: { name: "Capitol Tracker", handle: "@capitolflow", avatar: "🏛️" },
        content: `🚨 ${t.politician} (${t.party}) just ${t.action?.toLowerCase() || "traded"} ${t.ticker} — ${t.company}\nAmount: ${t.amount}`,
        tags: [t.ticker], sentiment: t.action === "Purchase" ? "bullish" : "bearish",
        time: "recent", likes: Math.floor(Math.random() * 300) + 50, reposts: Math.floor(Math.random() * 100), type: "congress",
      }));
      setPosts(p => [...cp, ...p.filter(x => x.type !== "congress")]);
    }
    setLoading(l => ({ ...l, congress: false }));
  }, []);

  const loadDarkPool = useCallback(async () => {
    setLoading(l => ({ ...l, darkpool: true }));
    const d = await aiSearch(
      `Return ONLY JSON array of 8 items. Each: {"ticker":"NVDA","type":"Dark Pool","volume":"2.4M shares","value":"$312M","sentiment":"bullish","detail":"Large block above ask","time":"today"}. Unusual institutional activity. No text.`,
      `Unusual institutional activity, dark pool trades, block trades, unusual options for NVDA META GOOGL MU SNDK WDC CEG GEV today`
    );
    if (Array.isArray(d)) setDarkPool(d);
    setLoading(l => ({ ...l, darkpool: false }));
  }, []);

  useEffect(() => { loadPrices(); loadIndices(); loadNews(); loadCongress(); loadDarkPool(); }, []);

  const refreshAll = () => { loadPrices(); loadIndices(); loadNews(); loadCongress(); loadDarkPool(); };

  const handlePost = () => {
    if (!newPost.trim()) return;
    const tags = postTag ? postTag.split(",").map(t => t.trim().toUpperCase()).filter(Boolean) : [];
    const detected = TK.filter(t => newPost.toUpperCase().includes(t));
    const allTags = [...new Set([...tags, ...detected])];
    const sent = /bull|buy|long|moon|up|calls/i.test(newPost) ? "bullish" : /bear|sell|short|puts|down/i.test(newPost) ? "bearish" : "neutral";
    setPosts(p => [{ id: `u-${Date.now()}`, author: profile, content: newPost, tags: allTags, sentiment: sent, time: "just now", likes: 0, reposts: 0, type: "user" }, ...p]);
    setNewPost(""); setPostTag(""); setShowCompose(false);
  };

  const movers = TK.filter(t => stocks[t]).sort((a, b) => Math.abs(stocks[b]?.changePct || 0) - Math.abs(stocks[a]?.changePct || 0));

  /* ─── STYLES ─── */
  const cardStyle = { background: "#18181b", borderRadius: 16, border: "1px solid #27272a", marginBottom: 10 };
  const chipStyle = (color) => ({ fontSize: 10, padding: "3px 8px", borderRadius: 20, background: `${color}18`, color, fontWeight: 600, display: "inline-block" });

  return (
    <div style={{
      maxWidth: 430, margin: "0 auto", minHeight: "100vh", background: "#09090b",
      color: "#d4d4d8", fontFamily: "'SF Pro Text', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      position: "relative", overflow: "hidden",
    }}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800;900&display=swap" rel="stylesheet" />

      {/* ═══ STATUS BAR SPACER ═══ */}
      <div style={{ height: 50, background: "#09090b" }} />

      {/* ═══ TOP HEADER ═══ */}
      <div style={{
        position: "sticky", top: 0, zIndex: 90, background: "rgba(9,9,11,0.85)",
        WebkitBackdropFilter: "blur(20px)", backdropFilter: "blur(20px)",
        borderBottom: "1px solid #1a1a1e",
      }}>
        {/* App Bar */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{
              width: 32, height: 32, borderRadius: 10,
              background: "linear-gradient(135deg, #6366f1, #06b6d4)",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 16, fontWeight: 900, color: "#fff",
            }}>◈</div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 800, color: "#fafafa", fontFamily: "DM Sans", letterSpacing: "-0.5px" }}>Insight</div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button onClick={refreshAll} disabled={anyLoading} style={{
              padding: "6px 12px", borderRadius: 20, border: "1px solid #27272a",
              background: anyLoading ? "#18181b" : "rgba(99,102,241,0.1)",
              color: anyLoading ? "#52525b" : "#818cf8",
              fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
            }}>
              {anyLoading ? "⟳" : "⟳ Sync"}
            </button>
            <div style={{
              width: 30, height: 30, borderRadius: "50%",
              background: "linear-gradient(135deg, #6366f1, #a855f7)",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 13, fontWeight: 800, color: "#fff",
            }}>◈</div>
          </div>
        </div>

        {/* Ticker Tape */}
        <div style={{ overflow: "hidden", height: 28, borderTop: "1px solid #1a1a1e" }}>
          <div style={{
            display: "flex", gap: 24, alignItems: "center", height: "100%",
            animation: "scroll 25s linear infinite", whiteSpace: "nowrap", paddingLeft: "100%",
          }}>
            {[...indices, ...indices].map((idx, i) => (
              <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11 }}>
                <span style={{ color: "#71717a", fontWeight: 600 }}>{idx.name || idx.symbol}</span>
                <span style={{ color: "#e4e4e7", fontWeight: 700 }}>{fmt(idx.price, 0)}</span>
                <span style={{ color: (idx.changePct || 0) >= 0 ? "#22c55e" : "#ef4444", fontWeight: 600 }}>
                  {(idx.changePct || 0) >= 0 ? "+" : ""}{fmt(idx.changePct || 0)}%
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ═══ SCROLLABLE CONTENT ═══ */}
      <div style={{ paddingBottom: 90, minHeight: "calc(100vh - 140px)" }}>

        {/* ──── FEED ──── */}
        {tab === "feed" && (
          <div style={{ padding: "12px 14px" }}>
            {/* Quick movers strip */}
            <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 12, WebkitOverflowScrolling: "touch" }}>
              {movers.slice(0, 8).map(t => {
                const s = stocks[t]; const pos = (s?.changePct || 0) >= 0;
                return (
                  <div key={t} onClick={() => { setDetailTicker(t); setTab("detail"); }} style={{
                    ...cardStyle, minWidth: 100, padding: "10px 12px", marginBottom: 0, flexShrink: 0, cursor: "pointer",
                    borderTop: `2px solid ${CC[SC[t]]}`,
                  }}>
                    <div style={{ fontSize: 13, fontWeight: 800, color: "#fafafa" }}>{t}</div>
                    <div style={{ fontSize: 11, color: "#71717a" }}>${fmt(s?.price)}</div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: pos ? "#22c55e" : "#ef4444" }}>
                      {pos ? "+" : ""}{fmt(s?.changePct || 0)}%
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Loading */}
            {anyLoading && posts.length === 0 && (
              <div style={{ textAlign: "center", padding: 50 }}>
                <div style={{ width: 36, height: 36, border: "3px solid #27272a", borderTop: "3px solid #6366f1", borderRadius: "50%", margin: "0 auto 14px", animation: "spin 1s linear infinite" }} />
                <div style={{ fontSize: 13, color: "#71717a" }}>Loading feeds...</div>
              </div>
            )}

            {/* Posts */}
            {posts.map(post => (
              <div key={post.id} style={{
                ...cardStyle, padding: 14,
                borderLeft: post.type === "congress" ? "3px solid #fb7185" : post.type === "news" ? "3px solid #fbbf24" : "3px solid transparent",
              }}>
                {/* Author row */}
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                  <div style={{
                    width: 36, height: 36, borderRadius: "50%", flexShrink: 0,
                    background: post.type === "news" ? "linear-gradient(135deg, #f59e0b, #ef4444)" : post.type === "congress" ? "linear-gradient(135deg, #ec4899, #6366f1)" : "linear-gradient(135deg, #6366f1, #a855f7)",
                    display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, color: "#fff",
                  }}>{post.author.avatar}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: "#fafafa" }}>{post.author.name}</span>
                      <span style={{ fontSize: 11, color: "#52525b" }}>{post.author.handle}</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{ fontSize: 11, color: "#3f3f46" }}>{post.time}</span>
                      {post.sentiment && (
                        <span style={{
                          fontSize: 9, padding: "1px 6px", borderRadius: 10, fontWeight: 700,
                          background: post.sentiment === "bullish" ? "#22c55e18" : post.sentiment === "bearish" ? "#ef444418" : "#71717a18",
                          color: post.sentiment === "bullish" ? "#22c55e" : post.sentiment === "bearish" ? "#ef4444" : "#71717a",
                        }}>{post.sentiment === "bullish" ? "▲ Bull" : post.sentiment === "bearish" ? "▼ Bear" : "— Neutral"}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Content */}
                <div style={{ fontSize: 14, color: "#d4d4d8", lineHeight: 1.6, whiteSpace: "pre-wrap", marginBottom: 10, wordBreak: "break-word" }}>{post.content}</div>

                {/* Tags */}
                {post.tags?.length > 0 && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                    {post.tags.map(t => (
                      <span key={t} onClick={(e) => { e.stopPropagation(); setDetailTicker(t); setTab("detail"); }}
                        style={{ ...chipStyle(CC[SC[t]] || "#818cf8"), cursor: "pointer", fontSize: 11, padding: "4px 10px" }}>
                        ${t} {stocks[t] ? fmt(stocks[t].price) : ""}
                      </span>
                    ))}
                  </div>
                )}

                {post.source && <div style={{ fontSize: 10, color: "#3f3f46", marginBottom: 8 }}>via {post.source}</div>}

                {/* Action bar */}
                <div style={{ display: "flex", justifyContent: "space-around", borderTop: "1px solid #27272a", paddingTop: 10 }}>
                  {[
                    { icon: liked[post.id] ? "♥" : "♡", val: post.likes, color: liked[post.id] ? "#ef4444" : "#71717a", fn: () => { setLiked(l => ({ ...l, [post.id]: !l[post.id] })); setPosts(p => p.map(x => x.id === post.id ? { ...x, likes: x.likes + (liked[post.id] ? -1 : 1) } : x)); }},
                    { icon: "↻", val: post.reposts, color: "#71717a", fn: () => {} },
                    { icon: "◇", val: (comments[post.id] || []).length || "", color: commentOpen === post.id ? "#6366f1" : "#71717a", fn: () => setCommentOpen(commentOpen === post.id ? null : post.id) },
                    { icon: saved[post.id] ? "★" : "☆", val: "", color: saved[post.id] ? "#fbbf24" : "#71717a", fn: () => setSaved(s => ({ ...s, [post.id]: !s[post.id] })) },
                  ].map((a, i) => (
                    <button key={i} onClick={a.fn} style={{
                      display: "flex", alignItems: "center", gap: 4, background: "none", border: "none",
                      color: a.color, fontSize: 13, cursor: "pointer", fontFamily: "inherit",
                      padding: "6px 12px", borderRadius: 8, WebkitTapHighlightColor: "transparent",
                    }}>
                      <span style={{ fontSize: 18 }}>{a.icon}</span>
                      {a.val !== "" && <span style={{ fontSize: 11 }}>{a.val}</span>}
                    </button>
                  ))}
                </div>

                {/* Comments */}
                {commentOpen === post.id && (
                  <div style={{ marginTop: 10, borderTop: "1px solid #27272a", paddingTop: 10 }}>
                    {(comments[post.id] || []).map((c, ci) => (
                      <div key={ci} style={{ display: "flex", gap: 8, marginBottom: 8, paddingLeft: 4 }}>
                        <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#6366f125", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#818cf8", flexShrink: 0 }}>◈</div>
                        <div>
                          <span style={{ fontSize: 11, fontWeight: 700, color: "#e4e4e7" }}>{c.author.name} </span>
                          <span style={{ fontSize: 10, color: "#3f3f46" }}>{c.time}</span>
                          <div style={{ fontSize: 12, color: "#a1a1aa", marginTop: 2 }}>{c.text}</div>
                        </div>
                      </div>
                    ))}
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <input value={commentText} onChange={e => setCommentText(e.target.value)}
                        onKeyDown={e => { if (e.key === "Enter") { setComments(c => ({ ...c, [post.id]: [...(c[post.id] || []), { author: profile, text: commentText, time: "now" }] })); setCommentText(""); }}}
                        placeholder="Reply..." style={{
                          flex: 1, padding: "10px 14px", borderRadius: 24, border: "1px solid #27272a",
                          background: "#09090b", color: "#d4d4d8", fontSize: 13, fontFamily: "inherit", outline: "none",
                        }} />
                      <button onClick={() => { if (commentText.trim()) { setComments(c => ({ ...c, [post.id]: [...(c[post.id] || []), { author: profile, text: commentText, time: "now" }] })); setCommentText(""); }}}
                        style={{ width: 36, height: 36, borderRadius: "50%", border: "none", background: "#6366f1", color: "#fff", fontSize: 14, cursor: "pointer", flexShrink: 0 }}>↑</button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* ──── MARKETS ──── */}
        {tab === "markets" && (
          <div style={{ padding: "12px 14px" }}>
            {/* Indices */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 14 }}>
              {indices.map(idx => {
                const pos = (idx.changePct || 0) >= 0;
                return (
                  <div key={idx.symbol} style={{ ...cardStyle, padding: "12px 14px", marginBottom: 0 }}>
                    <div style={{ fontSize: 11, color: "#71717a", fontWeight: 600, marginBottom: 2 }}>{idx.name || idx.symbol}</div>
                    <div style={{ fontSize: 18, fontWeight: 800, color: "#fafafa", fontFamily: "DM Sans" }}>{fmt(idx.price, 0)}</div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: pos ? "#22c55e" : "#ef4444" }}>
                      {pos ? "▲ +" : "▼ "}{fmt(Math.abs(idx.changePct || 0))}%
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ fontSize: 13, fontWeight: 700, color: "#a1a1aa", marginBottom: 10, letterSpacing: "-0.3px" }}>Watchlist</div>

            {/* Stock list */}
            {TK.map(t => {
              const s = stocks[t]; const pos = (s?.changePct || 0) >= 0;
              return (
                <div key={t} onClick={() => { setDetailTicker(t); setTab("detail"); }}
                  style={{ display: "flex", alignItems: "center", padding: "14px 0", borderBottom: "1px solid #1a1a1e", cursor: "pointer" }}>
                  <div style={{ width: 4, height: 32, borderRadius: 2, background: CC[SC[t]], marginRight: 10, flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{ fontSize: 15, fontWeight: 800, color: "#fafafa" }}>{t}</span>
                      <span style={chipStyle(CC[SC[t]])}>{SC[t]}</span>
                    </div>
                    <div style={{ fontSize: 12, color: "#52525b" }}>{NM[t]}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 16, fontWeight: 800, color: "#fafafa" }}>${s ? fmt(s.price) : "—"}</div>
                    <div style={{
                      fontSize: 12, fontWeight: 700, padding: "2px 8px", borderRadius: 6, display: "inline-block",
                      background: pos ? "#22c55e18" : "#ef444418", color: pos ? "#22c55e" : "#ef4444",
                    }}>{pos ? "+" : ""}{fmt(s?.changePct || 0)}%</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ──── DETAIL ──── */}
        {tab === "detail" && detailTicker && (() => {
          const s = stocks[detailTicker]; const pos = (s?.changePct || 0) >= 0;
          const relatedNews = news.filter(n => n.tickers?.includes(detailTicker));
          const relatedCongress = congress.filter(c => c.ticker === detailTicker);
          return (
            <div style={{ padding: "12px 14px" }}>
              <button onClick={() => setTab("markets")} style={{
                background: "none", border: "none", color: "#6366f1", fontSize: 14, fontWeight: 600,
                cursor: "pointer", fontFamily: "inherit", padding: "6px 0", marginBottom: 8,
              }}>← Back</button>

              <div style={{ ...cardStyle, padding: 18 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <span style={chipStyle(CC[SC[detailTicker]])}>{SFL[detailTicker]}</span>
                </div>
                <div style={{ fontSize: 28, fontWeight: 900, color: "#fafafa", fontFamily: "DM Sans", letterSpacing: "-1px" }}>{detailTicker}</div>
                <div style={{ fontSize: 14, color: "#71717a", marginBottom: 12 }}>{NM[detailTicker]}</div>
                <div style={{ fontSize: 36, fontWeight: 900, color: "#fafafa", fontFamily: "DM Sans", letterSpacing: "-1px" }}>${s ? fmt(s.price) : "—"}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4, marginBottom: 16 }}>
                  <span style={{
                    fontSize: 16, fontWeight: 700, padding: "4px 12px", borderRadius: 8,
                    background: pos ? "#22c55e18" : "#ef444418", color: pos ? "#22c55e" : "#ef4444",
                  }}>{pos ? "▲ +" : "▼ "}{fmt(s?.changePct || 0)}%</span>
                  <span style={{ fontSize: 13, color: "#71717a" }}>{pos ? "+" : ""}{fmt(s?.change || 0)} today</span>
                </div>

                {/* Stats */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  {[
                    { label: "Volume", value: s?.volume || "—" },
                    { label: "Mkt Cap", value: s?.marketCap || "—" },
                    { label: "Day High", value: s?.high ? `$${fmt(s.high)}` : "—" },
                    { label: "Day Low", value: s?.low ? `$${fmt(s.low)}` : "—" },
                  ].map(item => (
                    <div key={item.label} style={{ background: "#09090b", borderRadius: 10, padding: "10px 12px" }}>
                      <div style={{ fontSize: 10, color: "#52525b", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>{item.label}</div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: "#e4e4e7", marginTop: 2 }}>{item.value}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Related News */}
              {relatedNews.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#a1a1aa", marginBottom: 8 }}>Related News</div>
                  {relatedNews.map((n, i) => (
                    <div key={i} style={{ ...cardStyle, padding: 14 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "#e4e4e7", lineHeight: 1.4 }}>{n.headline}</div>
                      <div style={{ fontSize: 10, color: "#52525b", marginTop: 4 }}>{n.source} · {n.time}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* Congress trades for this ticker */}
              {relatedCongress.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#fb7185", marginBottom: 8 }}>🏛️ Congressional Activity</div>
                  {relatedCongress.map((c, i) => (
                    <div key={i} style={{ ...cardStyle, padding: 14, borderLeft: "3px solid #fb7185" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: "#fafafa" }}>{c.politician}</span>
                        <span style={{
                          fontSize: 10, padding: "3px 8px", borderRadius: 6, fontWeight: 700,
                          background: c.action === "Purchase" ? "#22c55e18" : "#ef444418",
                          color: c.action === "Purchase" ? "#22c55e" : "#ef4444",
                        }}>{c.action === "Purchase" ? "BUY" : "SELL"}</span>
                      </div>
                      <div style={{ fontSize: 12, color: "#fbbf24", fontWeight: 600, marginTop: 4 }}>{c.amount}</div>
                      <div style={{ fontSize: 11, color: "#52525b", marginTop: 2 }}>{c.date} · {c.chamber}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {/* ──── BACKDOOR ──── */}
        {tab === "backdoor" && (
          <div style={{ padding: "12px 14px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
              <div style={{ fontSize: 18, fontWeight: 900, color: "#fafafa", fontFamily: "DM Sans", letterSpacing: "-0.5px" }}>Backdoor</div>
              <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#ef4444", animation: "pulse 2s infinite" }} />
              <span style={{ fontSize: 10, color: "#ef4444", fontWeight: 700 }}>LIVE</span>
            </div>

            {/* Sub tabs */}
            <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
              {[
                { id: "congress", label: "🏛️ Congress", color: "#fb7185" },
                { id: "darkpool", label: "👁 Dark Pool", color: "#a78bfa" },
              ].map(t => (
                <button key={t.id} onClick={() => setBackdoorTab(t.id)} style={{
                  flex: 1, padding: "10px 0", borderRadius: 12, border: "none", cursor: "pointer",
                  fontFamily: "inherit", fontSize: 13, fontWeight: 700,
                  background: backdoorTab === t.id ? `${t.color}18` : "#18181b",
                  color: backdoorTab === t.id ? t.color : "#52525b",
                  WebkitTapHighlightColor: "transparent",
                }}>{t.label}</button>
              ))}
            </div>

            {/* Congress */}
            {backdoorTab === "congress" && (
              <>
                {loading.congress && <div style={{ textAlign: "center", padding: 30, color: "#52525b", fontSize: 12 }}>Loading STOCK Act filings...</div>}
                {congress.map((t, i) => (
                  <div key={i} style={{
                    ...cardStyle, padding: 14,
                    borderLeft: `3px solid ${t.action === "Purchase" ? "#22c55e" : "#ef4444"}`,
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: "#fafafa" }}>{t.politician}</div>
                        <div style={{ display: "flex", gap: 6, marginTop: 3 }}>
                          <span style={{
                            fontSize: 9, padding: "2px 7px", borderRadius: 6, fontWeight: 700,
                            background: t.party === "D" ? "#3b82f618" : "#ef444418",
                            color: t.party === "D" ? "#60a5fa" : "#f87171",
                          }}>{t.party === "D" ? "DEM" : "REP"}</span>
                          <span style={{ fontSize: 10, color: "#52525b" }}>{t.chamber}</span>
                        </div>
                      </div>
                      <span style={{
                        fontSize: 11, padding: "4px 10px", borderRadius: 8, fontWeight: 800,
                        background: t.action === "Purchase" ? "#22c55e18" : "#ef444418",
                        color: t.action === "Purchase" ? "#22c55e" : "#ef4444",
                      }}>{t.action === "Purchase" ? "▲ BUY" : "▼ SELL"}</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
                      <span onClick={() => { setDetailTicker(t.ticker); setTab("detail"); }}
                        style={{ fontSize: 16, fontWeight: 800, color: CC[SC[t.ticker]] || "#818cf8", cursor: "pointer" }}>{t.ticker}</span>
                      <span style={{ fontSize: 12, color: "#71717a" }}>{t.company}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8 }}>
                      <span style={{ fontSize: 14, fontWeight: 700, color: "#fbbf24" }}>{t.amount}</span>
                      <span style={{ fontSize: 11, color: "#3f3f46" }}>{t.date}</span>
                    </div>
                  </div>
                ))}
              </>
            )}

            {/* Dark Pool */}
            {backdoorTab === "darkpool" && (
              <>
                {loading.darkpool && <div style={{ textAlign: "center", padding: 30, color: "#52525b", fontSize: 12 }}>Scanning institutional flow...</div>}
                {darkPool.map((d, i) => (
                  <div key={i} style={{
                    ...cardStyle, padding: 14,
                    borderLeft: `3px solid ${d.sentiment === "bullish" ? "#22c55e" : "#ef4444"}`,
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span onClick={() => { setDetailTicker(d.ticker); setTab("detail"); }}
                          style={{ fontSize: 18, fontWeight: 800, color: CC[SC[d.ticker]] || "#818cf8", cursor: "pointer" }}>{d.ticker}</span>
                        <span style={chipStyle("#a78bfa")}>{d.type}</span>
                      </div>
                      <span style={{
                        fontSize: 10, padding: "3px 8px", borderRadius: 8, fontWeight: 700,
                        background: d.sentiment === "bullish" ? "#22c55e18" : "#ef444418",
                        color: d.sentiment === "bullish" ? "#22c55e" : "#ef4444",
                      }}>{d.sentiment === "bullish" ? "▲ Bull" : "▼ Bear"}</span>
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: "#fafafa" }}>{d.volume}</div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "#fbbf24" }}>{d.value}</div>
                    <div style={{ fontSize: 12, color: "#71717a", marginTop: 4 }}>{d.detail}</div>
                    <div style={{ fontSize: 10, color: "#3f3f46", marginTop: 2 }}>{d.time}</div>
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {/* ──── PROFILE ──── */}
        {tab === "profile" && (
          <div style={{ padding: "0 14px 20px" }}>
            {/* Cover */}
            <div style={{
              height: 140, borderRadius: "0 0 20px 20px", marginBottom: -35,
              background: "linear-gradient(135deg, #1e1b4b 0%, #0c4a6e 50%, #064e3b 100%)",
              position: "relative",
            }}>
              <div style={{
                position: "absolute", bottom: -28, left: 16,
                width: 64, height: 64, borderRadius: "50%",
                background: "linear-gradient(135deg, #6366f1, #06b6d4)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 28, fontWeight: 900, color: "#fff", border: "3px solid #09090b",
              }}>◈</div>
            </div>

            <div style={{ paddingTop: 40, paddingLeft: 4 }}>
              <div style={{ fontSize: 22, fontWeight: 900, color: "#fafafa", fontFamily: "DM Sans", letterSpacing: "-0.5px" }}>{profile.name}</div>
              <div style={{ fontSize: 13, color: "#71717a", marginBottom: 8 }}>{profile.handle}</div>
              <div style={{ fontSize: 13, color: "#a1a1aa", lineHeight: 1.5, marginBottom: 12 }}>
                Tracking superinvestor moves, congressional trades, storage shortage plays, and AI power infrastructure. Data-driven alpha.
              </div>
              <div style={{ display: "flex", gap: 16, fontSize: 13, marginBottom: 14 }}>
                <span><span style={{ color: "#fafafa", fontWeight: 800 }}>1,247</span> <span style={{ color: "#52525b" }}>followers</span></span>
                <span><span style={{ color: "#fafafa", fontWeight: 800 }}>89</span> <span style={{ color: "#52525b" }}>following</span></span>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 20 }}>
                {Object.entries(CFL).map(([s, c]) => (
                  <span key={s} style={chipStyle(c)}>{s}</span>
                ))}
              </div>
            </div>

            <div style={{ fontSize: 13, fontWeight: 700, color: "#71717a", marginBottom: 10 }}>Your Posts</div>
            {posts.filter(p => p.type === "user").length === 0 && (
              <div style={{ ...cardStyle, padding: 30, textAlign: "center", color: "#3f3f46", fontSize: 13 }}>
                No posts yet. Tap + to share your first insight.
              </div>
            )}
            {posts.filter(p => p.type === "user").map(post => (
              <div key={post.id} style={{ ...cardStyle, padding: 14 }}>
                <div style={{ fontSize: 13, color: "#d4d4d8", whiteSpace: "pre-wrap", marginBottom: 8 }}>{post.content}</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {post.tags?.map(t => <span key={t} style={chipStyle(CC[SC[t]] || "#818cf8")}>${t}</span>)}
                </div>
                <div style={{ fontSize: 10, color: "#3f3f46", marginTop: 6 }}>{post.time} · ♥ {post.likes}</div>
              </div>
            ))}

            {/* News & Headlines */}
            <div style={{ fontSize: 13, fontWeight: 700, color: "#71717a", margin: "20px 0 10px" }}>Latest Headlines</div>
            {news.slice(0, 5).map((n, i) => (
              <div key={i} style={{ ...cardStyle, padding: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "#e4e4e7", lineHeight: 1.4 }}>{n.headline}</div>
                <div style={{ fontSize: 10, color: "#52525b", marginTop: 4 }}>{n.source} · {n.time}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ═══ COMPOSE FAB ═══ */}
      {tab === "feed" && !showCompose && (
        <button onClick={() => setShowCompose(true)} style={{
          position: "fixed", bottom: 90, right: 20, width: 56, height: 56,
          borderRadius: "50%", border: "none", cursor: "pointer",
          background: "linear-gradient(135deg, #6366f1, #06b6d4)",
          color: "#fff", fontSize: 28, fontWeight: 300,
          boxShadow: "0 4px 24px rgba(99,102,241,0.4)",
          display: "flex", alignItems: "center", justifyContent: "center",
          zIndex: 80, WebkitTapHighlightColor: "transparent",
        }}>+</button>
      )}

      {/* ═══ COMPOSE SHEET ═══ */}
      {showCompose && (
        <div style={{
          position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 100,
          maxWidth: 430, margin: "0 auto",
        }}>
          <div onClick={() => setShowCompose(false)} style={{
            position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
            background: "rgba(0,0,0,0.6)", zIndex: 99,
          }} />
          <div style={{
            position: "relative", zIndex: 100,
            background: "#18181b", borderRadius: "20px 20px 0 0",
            padding: "16px 16px 32px", border: "1px solid #27272a", borderBottom: "none",
          }}>
            <div style={{ width: 36, height: 4, borderRadius: 2, background: "#3f3f46", margin: "0 auto 16px" }} />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <button onClick={() => setShowCompose(false)} style={{
                background: "none", border: "none", color: "#71717a", fontSize: 14, cursor: "pointer", fontFamily: "inherit",
              }}>Cancel</button>
              <span style={{ fontSize: 14, fontWeight: 700, color: "#fafafa" }}>New Post</span>
              <button onClick={handlePost} disabled={!newPost.trim()} style={{
                padding: "6px 16px", borderRadius: 20, border: "none",
                background: newPost.trim() ? "#6366f1" : "#27272a",
                color: newPost.trim() ? "#fff" : "#52525b",
                fontSize: 13, fontWeight: 700, cursor: newPost.trim() ? "pointer" : "default", fontFamily: "inherit",
              }}>Post</button>
            </div>
            <textarea value={newPost} onChange={e => setNewPost(e.target.value)} autoFocus
              placeholder="What's your market thesis?..." rows={4}
              style={{
                width: "100%", background: "transparent", border: "none", color: "#e4e4e7",
                fontSize: 15, fontFamily: "inherit", resize: "none", outline: "none", lineHeight: 1.6,
              }} />
            <input value={postTag} onChange={e => setPostTag(e.target.value)} placeholder="Tag tickers: NVDA, META..."
              style={{
                width: "100%", padding: "10px 14px", borderRadius: 12, border: "1px solid #27272a",
                background: "#09090b", color: "#d4d4d8", fontSize: 13, fontFamily: "inherit", outline: "none", marginTop: 8,
              }} />
          </div>
        </div>
      )}

      {/* ═══ BOTTOM TAB BAR ═══ */}
      <div style={{
        position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 80,
        maxWidth: 430, margin: "0 auto",
        background: "rgba(9,9,11,0.88)",
        WebkitBackdropFilter: "blur(24px)", backdropFilter: "blur(24px)",
        borderTop: "1px solid #1a1a1e",
        paddingBottom: 20,
      }}>
        <div style={{ display: "flex", justifyContent: "space-around", alignItems: "center", padding: "6px 0" }}>
          {[
            { id: "feed", icon: "⊡", label: "Feed" },
            { id: "markets", icon: "◎", label: "Markets" },
            { id: "backdoor", icon: "⌘", label: "Backdoor" },
            { id: "profile", icon: "◉", label: "Profile" },
          ].map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{
              display: "flex", flexDirection: "column", alignItems: "center", gap: 2,
              background: "none", border: "none", cursor: "pointer",
              color: tab === t.id ? "#818cf8" : "#52525b",
              fontFamily: "inherit", padding: "6px 12px",
              WebkitTapHighlightColor: "transparent",
              position: "relative",
            }}>
              <span style={{ fontSize: 22, lineHeight: 1 }}>{t.icon}</span>
              <span style={{ fontSize: 10, fontWeight: tab === t.id ? 700 : 500 }}>{t.label}</span>
              {t.id === "backdoor" && (
                <span style={{
                  position: "absolute", top: 4, right: 8,
                  width: 6, height: 6, borderRadius: "50%", background: "#ef4444",
                  animation: "pulse 2s infinite",
                }} />
              )}
              {tab === t.id && (
                <div style={{
                  position: "absolute", top: -1, left: "50%", transform: "translateX(-50%)",
                  width: 20, height: 2, borderRadius: 1, background: "#6366f1",
                }} />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ═══ GLOBAL STYLES ═══ */}
      <style>{`
        @keyframes spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.3}}
        @keyframes scroll{0%{transform:translateX(0)}100%{transform:translateX(-50%)}}
        *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
        body{margin:0;background:#09090b;overscroll-behavior:none}
        ::-webkit-scrollbar{display:none}
        textarea::placeholder,input::placeholder{color:#52525b}
        input,textarea,button{-webkit-appearance:none;appearance:none}
      `}</style>
    </div>
  );
}

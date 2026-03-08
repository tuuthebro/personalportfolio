import { useState, useEffect, useCallback, useRef } from "react";

/* ─── API HELPERS ─── */
async function aiSearch(systemPrompt, userMsg) {
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1000,
        system: systemPrompt,
        messages: [{ role: "user", content: userMsg }],
        tools: [{ type: "web_search_20250305", name: "web_search" }],
      }),
    });
    const data = await res.json();
    const txt = data.content?.filter((b) => b.type === "text").map((b) => b.text).join("") || "";
    const clean = txt.replace(/```json|```/g, "").trim();
    const s = clean.indexOf("["), e = clean.lastIndexOf("]");
    if (s !== -1 && e !== -1) return JSON.parse(clean.substring(s, e + 1));
    const os = clean.indexOf("{"), oe = clean.lastIndexOf("}");
    if (os !== -1 && oe !== -1) return JSON.parse(clean.substring(os, oe + 1));
    return null;
  } catch (e) { console.error(e); return null; }
}

const TICKERS = ["NVDA","GOOGL","META","AMZN","AAPL","TEM","SNDK","WDC","STX","MU","PSTG","CEG","GEV","VST","CCJ","NEE","AVGO","ETN","V","UBER"];
const NAMES = {NVDA:"NVIDIA",GOOGL:"Alphabet",META:"Meta",AMZN:"Amazon",AAPL:"Apple",TEM:"Tempus AI",SNDK:"SanDisk",WDC:"Western Digital",STX:"Seagate",MU:"Micron",PSTG:"Pure Storage",CEG:"Constellation",GEV:"GE Vernova",VST:"Vistra",CCJ:"Cameco",NEE:"NextEra",AVGO:"Broadcom",ETN:"Eaton",V:"Visa",UBER:"Uber"};
const SECTORS = {NVDA:"AI Infra",GOOGL:"AI Infra",META:"AI Infra",AMZN:"AI Infra",AAPL:"Super Pick",TEM:"AI Infra",SNDK:"Storage",WDC:"Storage",STX:"Storage",MU:"Storage",PSTG:"Storage",CEG:"Power",GEV:"Power",VST:"Power",CCJ:"Power",NEE:"Power",AVGO:"Congress",ETN:"Congress",V:"Super Pick",UBER:"Super Pick"};
const SCOLORS = {"AI Infra":"#a78bfa","Storage":"#22d3ee","Power":"#fbbf24","Super Pick":"#34d399","Congress":"#fb7185"};

/* ─── MAIN APP ─── */
export default function InsightSocial() {
  const [view, setView] = useState("feed");
  const [stocks, setStocks] = useState({});
  const [indices, setIndices] = useState([]);
  const [news, setNews] = useState([]);
  const [congressTrades, setCongressTrades] = useState([]);
  const [darkPool, setDarkPool] = useState([]);
  const [posts, setPosts] = useState([]);
  const [newPost, setNewPost] = useState("");
  const [postTag, setPostTag] = useState("");
  const [loading, setLoading] = useState({});
  const [lastRefresh, setLastRefresh] = useState(null);
  const [profile] = useState({ name: "Alpha Trader", handle: "@insightcapital", avatar: "◈", followers: 1247, following: 89 });
  const [likedPosts, setLikedPosts] = useState({});
  const [savedPosts, setSavedPosts] = useState({});
  const [commentOpen, setCommentOpen] = useState(null);
  const [commentText, setCommentText] = useState("");
  const [comments, setComments] = useState({});
  const [notifications, setNotifications] = useState([]);
  const [showNotif, setShowNotif] = useState(false);
  const scrollRef = useRef(null);

  /* ─── DATA LOADERS ─── */
  const loadPrices = useCallback(async () => {
    setLoading((l) => ({ ...l, prices: true }));
    const batches = [];
    for (let i = 0; i < TICKERS.length; i += 10) batches.push(TICKERS.slice(i, i + 10));
    const all = {};
    for (const batch of batches) {
      const d = await aiSearch(
        `Return ONLY a JSON array. Each: {"ticker":"XXX","price":123.45,"change":-1.23,"changePct":-0.98,"volume":"12M","marketCap":"1.2T","high":125,"low":121}. Real current data. No text.`,
        `Current stock prices: ${batch.join(", ")}`
      );
      if (Array.isArray(d)) d.forEach((s) => { all[s.ticker] = s; });
    }
    setStocks(all);
    setLoading((l) => ({ ...l, prices: false }));
    setLastRefresh(new Date());
  }, []);

  const loadIndices = useCallback(async () => {
    const d = await aiSearch(
      `Return ONLY JSON array. Each: {"symbol":"^GSPC","name":"S&P 500","price":5800,"changePct":0.21}. No text.`,
      `Current: S&P 500, DOW, NASDAQ, Russell 2000, VIX, Bitcoin USD, Gold, Crude Oil`
    );
    if (Array.isArray(d)) setIndices(d);
  }, []);

  const loadNews = useCallback(async () => {
    setLoading((l) => ({ ...l, news: true }));
    const d = await aiSearch(
      `Return ONLY JSON array of 8 items. Each: {"headline":"...","source":"...","time":"2h ago","tickers":["NVDA"],"sentiment":"bullish","summary":"One sentence summary"}. Focus on AI, storage shortage, nuclear energy, congressional trading. No text outside JSON.`,
      `Latest market-moving financial news today for AI stocks, memory/storage stocks, nuclear energy, and congressional stock trades`
    );
    if (Array.isArray(d)) {
      setNews(d);
      const autoPosts = d.slice(0, 3).map((n, i) => ({
        id: `news-${Date.now()}-${i}`,
        author: { name: "Market Wire", handle: "@marketwire", avatar: "⚡" },
        content: n.headline + (n.summary ? `\n\n${n.summary}` : ""),
        tags: n.tickers || [],
        sentiment: n.sentiment,
        time: n.time || "now",
        likes: Math.floor(Math.random() * 200) + 20,
        reposts: Math.floor(Math.random() * 50),
        source: n.source,
        type: "news",
      }));
      setPosts((p) => [...autoPosts, ...p.filter((x) => x.type !== "news")]);
    }
    setLoading((l) => ({ ...l, news: false }));
  }, []);

  const loadCongress = useCallback(async () => {
    setLoading((l) => ({ ...l, congress: true }));
    const d = await aiSearch(
      `Return ONLY JSON array of 10 recent congressional stock trades. Each: {"politician":"Name","party":"D","chamber":"House","ticker":"NVDA","action":"Purchase","amount":"$50K-$100K","date":"2026-02-15","company":"NVIDIA Corp"}. Use real recent data from STOCK Act filings. No text.`,
      `Most recent congressional stock trades filed in 2026, include Nancy Pelosi, Cleo Fields, Michael McCaul, Markwayne Mullin, John Hickenlooper trades`
    );
    if (Array.isArray(d)) {
      setCongressTrades(d);
      const cp = d.slice(0, 2).map((t, i) => ({
        id: `cong-${Date.now()}-${i}`,
        author: { name: "Capitol Tracker", handle: "@capitolflow", avatar: "🏛️" },
        content: `🚨 ${t.politician} (${t.party}) just ${t.action?.toLowerCase() || "traded"} ${t.ticker} — ${t.company}\nAmount: ${t.amount}\nFiled: ${t.date}`,
        tags: [t.ticker],
        sentiment: t.action === "Purchase" ? "bullish" : "bearish",
        time: "recent",
        likes: Math.floor(Math.random() * 300) + 50,
        reposts: Math.floor(Math.random() * 100) + 10,
        type: "congress",
      }));
      setPosts((p) => [...cp, ...p.filter((x) => x.type !== "congress")]);
    }
    setLoading((l) => ({ ...l, congress: false }));
  }, []);

  const loadDarkPool = useCallback(async () => {
    setLoading((l) => ({ ...l, darkpool: true }));
    const d = await aiSearch(
      `Return ONLY JSON array of 8 items showing unusual institutional activity. Each: {"ticker":"NVDA","type":"Dark Pool","volume":"2.4M shares","value":"$312M","sentiment":"bullish","detail":"Large block above ask","time":"today"}. Include dark pool prints, unusual options, institutional block trades for AI/storage/energy stocks. No text.`,
      `Unusual institutional activity, dark pool trades, large block trades, and unusual options flow for NVDA, META, GOOGL, MU, SNDK, WDC, CEG, GEV today`
    );
    if (Array.isArray(d)) setDarkPool(d);
    setLoading((l) => ({ ...l, darkpool: false }));
  }, []);

  useEffect(() => {
    loadPrices();
    loadIndices();
    loadNews();
    loadCongress();
    loadDarkPool();
  }, []);

  /* ─── USER ACTIONS ─── */
  const handlePost = () => {
    if (!newPost.trim()) return;
    const tagList = postTag ? postTag.split(",").map((t) => t.trim().toUpperCase()).filter(Boolean) : [];
    const detectedTickers = TICKERS.filter((t) => newPost.toUpperCase().includes(t));
    const allTags = [...new Set([...tagList, ...detectedTickers])];
    const sentiment = /bull|buy|long|moon|up|calls/i.test(newPost) ? "bullish" : /bear|sell|short|puts|down|crash/i.test(newPost) ? "bearish" : "neutral";
    const p = {
      id: `user-${Date.now()}`,
      author: profile,
      content: newPost,
      tags: allTags,
      sentiment,
      time: "just now",
      likes: 0,
      reposts: 0,
      type: "user",
    };
    setPosts((prev) => [p, ...prev]);
    setNewPost("");
    setPostTag("");
    setNotifications((n) => [{ text: "Your post is live!", time: "now" }, ...n]);
  };

  const toggleLike = (id) => {
    setLikedPosts((l) => ({ ...l, [id]: !l[id] }));
    setPosts((p) => p.map((x) => x.id === id ? { ...x, likes: x.likes + (likedPosts[id] ? -1 : 1) } : x));
  };

  const toggleSave = (id) => setSavedPosts((s) => ({ ...s, [id]: !s[id] }));

  const addComment = (postId) => {
    if (!commentText.trim()) return;
    setComments((c) => ({ ...c, [postId]: [...(c[postId] || []), { author: profile, text: commentText, time: "now" }] }));
    setCommentText("");
  };

  const fmt = (n, d = 2) => n != null ? Number(n).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }) : "—";

  const anyLoading = Object.values(loading).some(Boolean);

  /* ─── RENDER ─── */
  return (
    <div style={{ minHeight: "100vh", background: "#0a0a0f", color: "#d1d5db", fontFamily: "'JetBrains Mono', monospace" }}>
      <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@300;400;500;600;700;800&family=Outfit:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet" />

      {/* ═══ TICKER TAPE ═══ */}
      <div style={{ background: "#06060a", borderBottom: "1px solid #1a1a2e", overflow: "hidden", height: 32, position: "relative" }}>
        <div style={{ display: "flex", gap: 32, alignItems: "center", height: "100%", animation: "scroll 30s linear infinite", whiteSpace: "nowrap", paddingLeft: "100%" }}>
          {[...indices, ...indices].map((idx, i) => (
            <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11 }}>
              <span style={{ color: "#6b7280", fontWeight: 600 }}>{idx.name || idx.symbol}</span>
              <span style={{ color: "#e5e7eb", fontWeight: 700 }}>{fmt(idx.price, idx.symbol === "^VIX" ? 2 : 0)}</span>
              <span style={{ color: (idx.changePct || 0) >= 0 ? "#10b981" : "#ef4444", fontWeight: 600 }}>
                {(idx.changePct || 0) >= 0 ? "+" : ""}{fmt(idx.changePct || 0)}%
              </span>
            </span>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", minHeight: "calc(100vh - 32px)" }}>

        {/* ═══ LEFT SIDEBAR ═══ */}
        <div style={{ width: 220, background: "#0d0d14", borderRight: "1px solid #1a1a2e", padding: "16px 12px", flexShrink: 0, display: "flex", flexDirection: "column" }}>
          {/* LOGO */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 24 }}>
            <div style={{ width: 36, height: 36, borderRadius: 8, background: "linear-gradient(135deg, #6366f1, #06b6d4)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, fontWeight: 900, color: "#fff" }}>◈</div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#f3f4f6", fontFamily: "Outfit", letterSpacing: "-0.5px" }}>INSIGHT</div>
              <div style={{ fontSize: 8, color: "#4b5563", letterSpacing: "2px" }}>NETWORK</div>
            </div>
          </div>

          {/* NAV */}
          {[
            { id: "feed", icon: "⊡", label: "Feed" },
            { id: "markets", icon: "◎", label: "Markets" },
            { id: "backdoor", icon: "⌘", label: "Backdoor" },
            { id: "watchlist", icon: "★", label: "Watchlist" },
            { id: "profile", icon: "◉", label: "Profile" },
          ].map((item) => (
            <button key={item.id} onClick={() => setView(item.id)} style={{
              display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 8,
              border: "none", width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit",
              fontSize: 13, fontWeight: view === item.id ? 700 : 500, marginBottom: 2,
              background: view === item.id ? "linear-gradient(90deg, #6366f115, transparent)" : "transparent",
              color: view === item.id ? "#818cf8" : "#6b7280",
              borderLeft: view === item.id ? "2px solid #6366f1" : "2px solid transparent",
              transition: "all 0.2s",
            }}>
              <span style={{ fontSize: 16, width: 20, textAlign: "center" }}>{item.icon}</span>
              {item.label}
              {item.id === "backdoor" && <span style={{ marginLeft: "auto", width: 6, height: 6, borderRadius: "50%", background: "#ef4444", animation: "pulse 2s infinite" }} />}
            </button>
          ))}

          <div style={{ flex: 1 }} />

          {/* PROFILE CARD */}
          <div style={{ background: "#111118", borderRadius: 10, padding: 12, border: "1px solid #1a1a2e" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <div style={{ width: 32, height: 32, borderRadius: "50%", background: "linear-gradient(135deg, #6366f1, #a855f7)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 800, color: "#fff" }}>◈</div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#e5e7eb" }}>{profile.name}</div>
                <div style={{ fontSize: 9, color: "#6b7280" }}>{profile.handle}</div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 12, fontSize: 10 }}>
              <span><span style={{ color: "#e5e7eb", fontWeight: 700 }}>{profile.followers}</span> <span style={{ color: "#4b5563" }}>followers</span></span>
              <span><span style={{ color: "#e5e7eb", fontWeight: 700 }}>{profile.following}</span> <span style={{ color: "#4b5563" }}>following</span></span>
            </div>
          </div>

          {/* REFRESH */}
          <button onClick={() => { loadPrices(); loadIndices(); loadNews(); loadCongress(); loadDarkPool(); }} disabled={anyLoading} style={{
            marginTop: 10, padding: "8px 12px", borderRadius: 8, border: "1px solid #1a1a2e",
            background: anyLoading ? "#111118" : "#6366f115", color: anyLoading ? "#4b5563" : "#818cf8",
            fontSize: 11, fontWeight: 600, cursor: anyLoading ? "default" : "pointer", fontFamily: "inherit", width: "100%",
          }}>
            {anyLoading ? "⟳ Syncing..." : "⟳ Refresh All"}
          </button>
          {lastRefresh && <div style={{ fontSize: 8, color: "#374151", textAlign: "center", marginTop: 4 }}>Updated {lastRefresh.toLocaleTimeString()}</div>}
        </div>

        {/* ═══ MAIN CONTENT ═══ */}
        <div ref={scrollRef} style={{ flex: 1, overflowY: "auto", maxHeight: "calc(100vh - 32px)" }}>

          {/* ─── FEED VIEW ─── */}
          {view === "feed" && (
            <div style={{ maxWidth: 680, margin: "0 auto", padding: "16px" }}>
              {/* COMPOSE */}
              <div style={{ background: "#111118", borderRadius: 12, padding: 16, border: "1px solid #1a1a2e", marginBottom: 16 }}>
                <div style={{ display: "flex", gap: 10 }}>
                  <div style={{ width: 36, height: 36, borderRadius: "50%", background: "linear-gradient(135deg, #6366f1, #a855f7)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, fontWeight: 800, color: "#fff", flexShrink: 0 }}>◈</div>
                  <div style={{ flex: 1 }}>
                    <textarea value={newPost} onChange={(e) => setNewPost(e.target.value)} placeholder="Share your market insight..." rows={3} style={{
                      width: "100%", background: "transparent", border: "none", color: "#e5e7eb",
                      fontSize: 13, fontFamily: "inherit", resize: "none", outline: "none", lineHeight: 1.5,
                    }} />
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, borderTop: "1px solid #1a1a2e", paddingTop: 10 }}>
                      <input value={postTag} onChange={(e) => setPostTag(e.target.value)} placeholder="Tickers: NVDA, META..." style={{
                        flex: 1, padding: "6px 10px", borderRadius: 6, border: "1px solid #1a1a2e",
                        background: "#0a0a0f", color: "#d1d5db", fontSize: 11, fontFamily: "inherit", outline: "none",
                      }} />
                      <button onClick={handlePost} style={{
                        padding: "7px 18px", borderRadius: 20, border: "none",
                        background: newPost.trim() ? "linear-gradient(135deg, #6366f1, #06b6d4)" : "#1a1a2e",
                        color: newPost.trim() ? "#fff" : "#4b5563", fontSize: 11, fontWeight: 700,
                        cursor: newPost.trim() ? "pointer" : "default", fontFamily: "inherit",
                      }}>Post</button>
                    </div>
                  </div>
                </div>
              </div>

              {/* LOADING */}
              {anyLoading && posts.length === 0 && (
                <div style={{ textAlign: "center", padding: 40 }}>
                  <div style={{ width: 40, height: 40, border: "3px solid #1a1a2e", borderTop: "3px solid #6366f1", borderRadius: "50%", margin: "0 auto 12px", animation: "spin 1s linear infinite" }} />
                  <div style={{ fontSize: 12, color: "#6b7280" }}>Pulling live feeds...</div>
                </div>
              )}

              {/* POSTS */}
              {posts.map((post) => (
                <div key={post.id} style={{
                  background: "#111118", borderRadius: 12, padding: 16, border: "1px solid #1a1a2e",
                  marginBottom: 10, transition: "all 0.2s",
                  borderLeft: post.type === "congress" ? "3px solid #fb7185" : post.type === "news" ? "3px solid #fbbf24" : "3px solid transparent",
                }}>
                  {/* Header */}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                    <div style={{
                      width: 32, height: 32, borderRadius: "50%",
                      background: post.type === "news" ? "linear-gradient(135deg, #f59e0b, #ef4444)" : post.type === "congress" ? "linear-gradient(135deg, #ec4899, #6366f1)" : "linear-gradient(135deg, #6366f1, #a855f7)",
                      display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, color: "#fff",
                    }}>{post.author.avatar}</div>
                    <div style={{ flex: 1 }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: "#e5e7eb" }}>{post.author.name}</span>
                      <span style={{ fontSize: 11, color: "#4b5563", marginLeft: 6 }}>{post.author.handle}</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      {post.sentiment && (
                        <span style={{
                          fontSize: 8, padding: "2px 6px", borderRadius: 3, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px",
                          background: post.sentiment === "bullish" ? "#10b98115" : post.sentiment === "bearish" ? "#ef444415" : "#6b728015",
                          color: post.sentiment === "bullish" ? "#10b981" : post.sentiment === "bearish" ? "#ef4444" : "#6b7280",
                        }}>{post.sentiment === "bullish" ? "▲ BULL" : post.sentiment === "bearish" ? "▼ BEAR" : "— NEUT"}</span>
                      )}
                      <span style={{ fontSize: 10, color: "#374151" }}>{post.time}</span>
                    </div>
                  </div>

                  {/* Content */}
                  <div style={{ fontSize: 13, color: "#d1d5db", lineHeight: 1.6, whiteSpace: "pre-wrap", marginBottom: 10 }}>{post.content}</div>

                  {/* Tags */}
                  {post.tags?.length > 0 && (
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 10 }}>
                      {post.tags.map((t) => (
                        <span key={t} style={{
                          fontSize: 10, padding: "2px 8px", borderRadius: 4, fontWeight: 600,
                          background: `${SCOLORS[SECTORS[t]] || "#6366f1"}15`,
                          color: SCOLORS[SECTORS[t]] || "#818cf8",
                          border: `1px solid ${SCOLORS[SECTORS[t]] || "#6366f1"}30`,
                        }}>${t} {stocks[t] ? `${fmt(stocks[t].price)}` : ""}</span>
                      ))}
                    </div>
                  )}

                  {post.source && <div style={{ fontSize: 9, color: "#374151", marginBottom: 8 }}>via {post.source}</div>}

                  {/* Actions */}
                  <div style={{ display: "flex", gap: 20, borderTop: "1px solid #1a1a2e", paddingTop: 10 }}>
                    {[
                      { icon: likedPosts[post.id] ? "♥" : "♡", label: post.likes + (likedPosts[post.id] ? 1 : 0) - (likedPosts[post.id] === false ? 0 : 0), color: likedPosts[post.id] ? "#ef4444" : "#4b5563", onClick: () => toggleLike(post.id) },
                      { icon: "↻", label: post.reposts, color: "#4b5563", onClick: () => {} },
                      { icon: "◇", label: (comments[post.id] || []).length || "", color: commentOpen === post.id ? "#6366f1" : "#4b5563", onClick: () => setCommentOpen(commentOpen === post.id ? null : post.id) },
                      { icon: savedPosts[post.id] ? "★" : "☆", label: "", color: savedPosts[post.id] ? "#fbbf24" : "#4b5563", onClick: () => toggleSave(post.id) },
                    ].map((a, i) => (
                      <button key={i} onClick={a.onClick} style={{
                        display: "flex", alignItems: "center", gap: 4, background: "none", border: "none",
                        color: a.color, fontSize: 12, cursor: "pointer", fontFamily: "inherit", padding: "2px 4px",
                      }}>
                        <span style={{ fontSize: 14 }}>{a.icon}</span>
                        <span style={{ fontSize: 10 }}>{a.label}</span>
                      </button>
                    ))}
                  </div>

                  {/* Comments */}
                  {commentOpen === post.id && (
                    <div style={{ marginTop: 10, borderTop: "1px solid #1a1a2e", paddingTop: 10 }}>
                      {(comments[post.id] || []).map((c, ci) => (
                        <div key={ci} style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                          <div style={{ width: 20, height: 20, borderRadius: "50%", background: "#6366f130", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 8, color: "#818cf8" }}>◈</div>
                          <div>
                            <span style={{ fontSize: 10, fontWeight: 700, color: "#e5e7eb" }}>{c.author.name}</span>
                            <span style={{ fontSize: 10, color: "#374151", marginLeft: 4 }}>{c.time}</span>
                            <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 2 }}>{c.text}</div>
                          </div>
                        </div>
                      ))}
                      <div style={{ display: "flex", gap: 6 }}>
                        <input value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder="Reply..."
                          onKeyDown={(e) => e.key === "Enter" && addComment(post.id)}
                          style={{ flex: 1, padding: "6px 10px", borderRadius: 6, border: "1px solid #1a1a2e", background: "#0a0a0f", color: "#d1d5db", fontSize: 11, fontFamily: "inherit", outline: "none" }} />
                        <button onClick={() => addComment(post.id)} style={{
                          padding: "6px 12px", borderRadius: 6, border: "none", background: "#6366f120",
                          color: "#818cf8", fontSize: 10, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
                        }}>Send</button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* ─── MARKETS VIEW ─── */}
          {view === "markets" && (
            <div style={{ padding: 16 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, color: "#f3f4f6", fontFamily: "Outfit", margin: "0 0 16px", letterSpacing: "-0.5px" }}>Live Markets</h2>

              {/* Indices */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 8, marginBottom: 20 }}>
                {indices.map((idx) => {
                  const pos = (idx.changePct || 0) >= 0;
                  return (
                    <div key={idx.symbol} style={{ background: "#111118", borderRadius: 10, padding: 12, border: "1px solid #1a1a2e" }}>
                      <div style={{ fontSize: 10, color: "#6b7280", fontWeight: 600, marginBottom: 4 }}>{idx.name || idx.symbol}</div>
                      <div style={{ fontSize: 18, fontWeight: 800, color: "#f3f4f6" }}>{fmt(idx.price, 0)}</div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: pos ? "#10b981" : "#ef4444" }}>
                        {pos ? "▲" : "▼"} {fmt(Math.abs(idx.changePct || 0))}%
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Stock Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 8 }}>
                {TICKERS.map((t) => {
                  const s = stocks[t];
                  const pos = (s?.changePct || 0) >= 0;
                  return (
                    <div key={t} style={{
                      background: "#111118", borderRadius: 10, padding: 14, border: "1px solid #1a1a2e",
                      borderTop: `2px solid ${SCOLORS[SECTORS[t]]}`,
                    }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                        <div>
                          <div style={{ fontSize: 15, fontWeight: 800, color: "#f3f4f6" }}>{t}</div>
                          <div style={{ fontSize: 9, color: "#4b5563" }}>{NAMES[t]}</div>
                        </div>
                        <span style={{ fontSize: 8, padding: "2px 6px", borderRadius: 3, background: `${SCOLORS[SECTORS[t]]}15`, color: SCOLORS[SECTORS[t]], fontWeight: 600 }}>{SECTORS[t]}</span>
                      </div>
                      <div style={{ fontSize: 20, fontWeight: 800, color: "#f3f4f6", marginTop: 8 }}>
                        ${s ? fmt(s.price) : "—"}
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: pos ? "#10b981" : "#ef4444" }}>
                          {pos ? "+" : ""}{fmt(s?.changePct || 0)}%
                        </span>
                        <span style={{ fontSize: 9, color: "#374151" }}>Vol: {s?.volume || "—"}</span>
                      </div>
                      <div style={{ fontSize: 9, color: "#374151", marginTop: 4 }}>Cap: {s?.marketCap || "—"}</div>
                      {s?.high && <div style={{ fontSize: 9, color: "#374151" }}>H: ${fmt(s.high)} · L: ${fmt(s.low)}</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ─── BACKDOOR VIEW ─── */}
          {view === "backdoor" && (
            <div style={{ padding: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
                <h2 style={{ fontSize: 18, fontWeight: 800, color: "#f3f4f6", fontFamily: "Outfit", margin: 0, letterSpacing: "-0.5px" }}>Backdoor Intelligence</h2>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#ef4444", animation: "pulse 2s infinite" }} />
                <span style={{ fontSize: 9, color: "#ef4444", fontWeight: 600 }}>LIVE</span>
              </div>

              {/* CONGRESS TRADES */}
              <div style={{ marginBottom: 24 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                  <span style={{ fontSize: 18 }}>🏛️</span>
                  <h3 style={{ fontSize: 14, fontWeight: 700, color: "#fb7185", margin: 0 }}>Congressional Trades</h3>
                  <span style={{ fontSize: 9, color: "#4b5563" }}>STOCK Act Filings</span>
                </div>
                {loading.congress && <div style={{ fontSize: 11, color: "#4b5563", padding: 20, textAlign: "center" }}>Loading congressional data...</div>}
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                    <thead>
                      <tr style={{ background: "#111118" }}>
                        {["Politician", "Party", "Chamber", "Ticker", "Action", "Amount", "Date"].map((h) => (
                          <th key={h} style={{ padding: "8px 10px", textAlign: "left", color: "#4b5563", fontWeight: 700, fontSize: 9, letterSpacing: "1px", textTransform: "uppercase", borderBottom: "1px solid #1a1a2e" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {congressTrades.map((t, i) => (
                        <tr key={i} style={{ background: i % 2 === 0 ? "#0d0d14" : "#111118", borderBottom: "1px solid #1a1a2e15" }}>
                          <td style={{ padding: "8px 10px", fontWeight: 600, color: "#e5e7eb" }}>{t.politician}</td>
                          <td style={{ padding: "8px 10px" }}>
                            <span style={{
                              padding: "2px 6px", borderRadius: 3, fontSize: 9, fontWeight: 700,
                              background: t.party === "D" ? "#3b82f615" : "#ef444415",
                              color: t.party === "D" ? "#60a5fa" : "#f87171",
                            }}>{t.party === "D" ? "DEM" : "REP"}</span>
                          </td>
                          <td style={{ padding: "8px 10px", color: "#6b7280" }}>{t.chamber}</td>
                          <td style={{ padding: "8px 10px" }}>
                            <span style={{ fontWeight: 700, color: SCOLORS[SECTORS[t.ticker]] || "#818cf8" }}>{t.ticker}</span>
                            <span style={{ fontSize: 9, color: "#4b5563", marginLeft: 4 }}>{t.company}</span>
                          </td>
                          <td style={{ padding: "8px 10px" }}>
                            <span style={{
                              padding: "2px 6px", borderRadius: 3, fontSize: 9, fontWeight: 700,
                              background: t.action === "Purchase" ? "#10b98115" : "#ef444415",
                              color: t.action === "Purchase" ? "#10b981" : "#ef4444",
                            }}>{t.action === "Purchase" ? "▲ BUY" : "▼ SELL"}</span>
                          </td>
                          <td style={{ padding: "8px 10px", color: "#fbbf24", fontWeight: 600 }}>{t.amount}</td>
                          <td style={{ padding: "8px 10px", color: "#4b5563" }}>{t.date}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* DARK POOL / UNUSUAL ACTIVITY */}
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                  <span style={{ fontSize: 18 }}>👁</span>
                  <h3 style={{ fontSize: 14, fontWeight: 700, color: "#a78bfa", margin: 0 }}>Unusual Institutional Flow</h3>
                  <span style={{ fontSize: 9, color: "#4b5563" }}>Dark Pool & Block Trades</span>
                </div>
                {loading.darkpool && <div style={{ fontSize: 11, color: "#4b5563", padding: 20, textAlign: "center" }}>Scanning institutional flow...</div>}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 8 }}>
                  {darkPool.map((d, i) => (
                    <div key={i} style={{
                      background: "#111118", borderRadius: 10, padding: 14, border: "1px solid #1a1a2e",
                      borderLeft: `3px solid ${d.sentiment === "bullish" ? "#10b981" : d.sentiment === "bearish" ? "#ef4444" : "#6b7280"}`,
                    }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ fontSize: 16, fontWeight: 800, color: SCOLORS[SECTORS[d.ticker]] || "#818cf8" }}>{d.ticker}</span>
                          <span style={{ fontSize: 8, padding: "2px 6px", borderRadius: 3, background: "#a78bfa15", color: "#a78bfa", fontWeight: 600 }}>{d.type}</span>
                        </div>
                        <span style={{
                          fontSize: 8, padding: "2px 6px", borderRadius: 3, fontWeight: 700,
                          background: d.sentiment === "bullish" ? "#10b98115" : "#ef444415",
                          color: d.sentiment === "bullish" ? "#10b981" : "#ef4444",
                        }}>{d.sentiment === "bullish" ? "▲ BULL" : "▼ BEAR"}</span>
                      </div>
                      <div style={{ fontSize: 12, color: "#e5e7eb", fontWeight: 600, marginBottom: 2 }}>{d.volume}</div>
                      <div style={{ fontSize: 11, color: "#fbbf24", fontWeight: 600, marginBottom: 4 }}>{d.value}</div>
                      <div style={{ fontSize: 10, color: "#6b7280" }}>{d.detail}</div>
                      <div style={{ fontSize: 9, color: "#374151", marginTop: 4 }}>{d.time}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ─── WATCHLIST VIEW ─── */}
          {view === "watchlist" && (
            <div style={{ padding: 16 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, color: "#f3f4f6", fontFamily: "Outfit", margin: "0 0 16px" }}>Your Watchlist</h2>
              <div style={{ overflowX: "auto", borderRadius: 10, border: "1px solid #1a1a2e" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                  <thead>
                    <tr style={{ background: "#111118" }}>
                      {["Ticker", "Name", "Sector", "Price", "Change", "Volume", "Mkt Cap", "Day Range"].map((h) => (
                        <th key={h} style={{ padding: "10px 12px", textAlign: h === "Ticker" || h === "Name" || h === "Sector" ? "left" : "right", color: "#4b5563", fontWeight: 700, fontSize: 9, letterSpacing: "1px", textTransform: "uppercase", borderBottom: "1px solid #1a1a2e" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {TICKERS.map((t, i) => {
                      const s = stocks[t];
                      const pos = (s?.changePct || 0) >= 0;
                      return (
                        <tr key={t} style={{ background: i % 2 === 0 ? "#0a0a0f" : "#0d0d14", borderBottom: "1px solid #1a1a2e20" }}
                          onMouseEnter={(e) => e.currentTarget.style.background = "#1a1a2e30"}
                          onMouseLeave={(e) => e.currentTarget.style.background = i % 2 === 0 ? "#0a0a0f" : "#0d0d14"}>
                          <td style={{ padding: "10px 12px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                              <div style={{ width: 3, height: 24, borderRadius: 2, background: SCOLORS[SECTORS[t]] }} />
                              <span style={{ fontWeight: 800, color: "#f3f4f6", fontSize: 14 }}>{t}</span>
                            </div>
                          </td>
                          <td style={{ padding: "10px 12px", color: "#6b7280", fontSize: 11 }}>{NAMES[t]}</td>
                          <td style={{ padding: "10px 12px" }}>
                            <span style={{ fontSize: 9, padding: "2px 6px", borderRadius: 3, background: `${SCOLORS[SECTORS[t]]}15`, color: SCOLORS[SECTORS[t]], fontWeight: 600 }}>{SECTORS[t]}</span>
                          </td>
                          <td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 800, color: "#f3f4f6", fontSize: 14 }}>${s ? fmt(s.price) : "—"}</td>
                          <td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 700, color: pos ? "#10b981" : "#ef4444" }}>
                            {pos ? "+" : ""}{fmt(s?.changePct || 0)}%
                          </td>
                          <td style={{ padding: "10px 12px", textAlign: "right", color: "#6b7280", fontSize: 11 }}>{s?.volume || "—"}</td>
                          <td style={{ padding: "10px 12px", textAlign: "right", color: "#6b7280", fontSize: 11 }}>{s?.marketCap || "—"}</td>
                          <td style={{ padding: "10px 12px", textAlign: "right", color: "#4b5563", fontSize: 10 }}>
                            {s?.low && s?.high ? `$${fmt(s.low)} — $${fmt(s.high)}` : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ─── PROFILE VIEW ─── */}
          {view === "profile" && (
            <div style={{ maxWidth: 680, margin: "0 auto", padding: 16 }}>
              {/* Cover */}
              <div style={{
                height: 120, borderRadius: "12px 12px 0 0",
                background: "linear-gradient(135deg, #1e1b4b, #0f172a, #164e63)",
                position: "relative",
              }}>
                <div style={{
                  position: "absolute", bottom: -30, left: 20,
                  width: 64, height: 64, borderRadius: "50%",
                  background: "linear-gradient(135deg, #6366f1, #06b6d4)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 28, fontWeight: 900, color: "#fff",
                  border: "3px solid #0a0a0f",
                }}>◈</div>
              </div>
              <div style={{ background: "#111118", borderRadius: "0 0 12px 12px", border: "1px solid #1a1a2e", borderTop: "none", padding: "40px 20px 20px" }}>
                <div style={{ fontSize: 20, fontWeight: 800, color: "#f3f4f6", fontFamily: "Outfit" }}>{profile.name}</div>
                <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 10 }}>{profile.handle}</div>
                <div style={{ fontSize: 12, color: "#9ca3af", marginBottom: 12, lineHeight: 1.5 }}>
                  Tracking superinvestor moves, congressional trades, storage shortage plays, AI power infrastructure, and institutional dark pool flow. Data-driven alpha.
                </div>
                <div style={{ display: "flex", gap: 16, fontSize: 12, marginBottom: 16 }}>
                  <span><span style={{ color: "#f3f4f6", fontWeight: 700 }}>{profile.followers}</span> <span style={{ color: "#4b5563" }}>followers</span></span>
                  <span><span style={{ color: "#f3f4f6", fontWeight: 700 }}>{profile.following}</span> <span style={{ color: "#4b5563" }}>following</span></span>
                  <span><span style={{ color: "#f3f4f6", fontWeight: 700 }}>{posts.filter((p) => p.type === "user").length}</span> <span style={{ color: "#4b5563" }}>posts</span></span>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {Object.entries(SCOLORS).map(([s, c]) => (
                    <span key={s} style={{ fontSize: 9, padding: "3px 8px", borderRadius: 4, background: `${c}15`, color: c, fontWeight: 600, border: `1px solid ${c}25` }}>{s}</span>
                  ))}
                </div>
              </div>

              {/* Your Posts */}
              <div style={{ marginTop: 16, fontSize: 13, fontWeight: 700, color: "#6b7280", marginBottom: 10 }}>Your Posts</div>
              {posts.filter((p) => p.type === "user").length === 0 && (
                <div style={{ background: "#111118", borderRadius: 10, padding: 30, border: "1px solid #1a1a2e", textAlign: "center", color: "#374151", fontSize: 12 }}>
                  No posts yet. Share your first market insight from the Feed.
                </div>
              )}
              {posts.filter((p) => p.type === "user").map((post) => (
                <div key={post.id} style={{ background: "#111118", borderRadius: 10, padding: 14, border: "1px solid #1a1a2e", marginBottom: 8 }}>
                  <div style={{ fontSize: 12, color: "#d1d5db", whiteSpace: "pre-wrap", marginBottom: 6 }}>{post.content}</div>
                  <div style={{ display: "flex", gap: 4 }}>
                    {post.tags?.map((t) => (
                      <span key={t} style={{ fontSize: 9, padding: "2px 6px", borderRadius: 3, background: `${SCOLORS[SECTORS[t]] || "#6366f1"}15`, color: SCOLORS[SECTORS[t]] || "#818cf8", fontWeight: 600 }}>${t}</span>
                    ))}
                  </div>
                  <div style={{ fontSize: 9, color: "#374151", marginTop: 6 }}>{post.time} · {post.likes} likes</div>
                </div>
              ))}
            </div>
          )}

        </div>

        {/* ═══ RIGHT SIDEBAR ═══ */}
        <div style={{ width: 260, background: "#0d0d14", borderLeft: "1px solid #1a1a2e", padding: 14, flexShrink: 0, overflowY: "auto", maxHeight: "calc(100vh - 32px)" }}>

          {/* TOP MOVERS */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#6b7280", marginBottom: 10, textTransform: "uppercase", letterSpacing: "1px" }}>Top Movers</div>
            {TICKERS.filter((t) => stocks[t]).sort((a, b) => Math.abs(stocks[b]?.changePct || 0) - Math.abs(stocks[a]?.changePct || 0)).slice(0, 6).map((t) => {
              const s = stocks[t];
              const pos = (s.changePct || 0) >= 0;
              return (
                <div key={t} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid #1a1a2e20" }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "#e5e7eb" }}>{t}</div>
                    <div style={{ fontSize: 9, color: "#4b5563" }}>${fmt(s.price)}</div>
                  </div>
                  <span style={{
                    fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 4,
                    background: pos ? "#10b98115" : "#ef444415",
                    color: pos ? "#10b981" : "#ef4444",
                  }}>{pos ? "+" : ""}{fmt(s.changePct)}%</span>
                </div>
              );
            })}
          </div>

          {/* TRENDING TAGS */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#6b7280", marginBottom: 10, textTransform: "uppercase", letterSpacing: "1px" }}>Trending</div>
            {[
              { tag: "#StorageShortage", desc: "NAND prices surging 50%+", posts: "2.4K" },
              { tag: "#AIEnergy", desc: "Nuclear deals with Big Tech", posts: "1.8K" },
              { tag: "#CongressTrades", desc: "Pelosi, Fields buying AI", posts: "3.1K" },
              { tag: "#DarkPool", desc: "Unusual institutional flow", posts: "890" },
              { tag: "#MemoryChips", desc: "DRAM shortage into 2027", posts: "1.2K" },
            ].map((t) => (
              <div key={t.tag} style={{ padding: "6px 0", borderBottom: "1px solid #1a1a2e20" }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#818cf8" }}>{t.tag}</div>
                <div style={{ fontSize: 9, color: "#4b5563" }}>{t.desc} · {t.posts} posts</div>
              </div>
            ))}
          </div>

          {/* LATEST NEWS */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#6b7280", marginBottom: 10, textTransform: "uppercase", letterSpacing: "1px" }}>Headlines</div>
            {news.slice(0, 5).map((n, i) => (
              <div key={i} style={{ padding: "8px 0", borderBottom: "1px solid #1a1a2e20" }}>
                <div style={{ fontSize: 11, color: "#d1d5db", lineHeight: 1.4, fontWeight: 500, marginBottom: 3 }}>{n.headline}</div>
                <div style={{ fontSize: 9, color: "#374151" }}>{n.source} · {n.time}</div>
              </div>
            ))}
          </div>

          {/* DISCLAIMER */}
          <div style={{ marginTop: 20, fontSize: 8, color: "#1f2937", lineHeight: 1.5, padding: "10px 0", borderTop: "1px solid #1a1a2e" }}>
            ⚠ Not financial advice. Data via AI web search. Prices may be delayed. Congressional trades from public STOCK Act filings.
            Always verify with your broker.
          </div>
        </div>

      </div>

      <style>{`
        @keyframes spin { from{transform:rotate(0)}to{transform:rotate(360deg)} }
        @keyframes pulse { 0%,100%{opacity:1}50%{opacity:0.3} }
        @keyframes scroll { 0%{transform:translateX(0)}100%{transform:translateX(-50%)} }
        *{box-sizing:border-box}
        ::-webkit-scrollbar{width:5px}
        ::-webkit-scrollbar-track{background:transparent}
        ::-webkit-scrollbar-thumb{background:#1a1a2e;border-radius:3px}
        textarea::placeholder,input::placeholder{color:#374151}
      `}</style>
    </div>
  );
}

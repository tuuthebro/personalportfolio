/**
 * src/visualization/RecommendationsPanel.jsx
 *
 * Reusable UI panel that renders portfolio recommendations produced by the
 * insights module.  Designed to be embedded into both insight-social.jsx
 * (desktop) and insight-mobile.jsx (mobile) without modification.
 *
 * Props
 * ─────
 * recommendations  {object[]}  Array of Recommendation / AIRecommendation objects
 * sectorColors     {object}    sector → hex colour map
 *
 * No external dependencies beyond React itself.
 */

import { useState } from "react";

const ACTION_COLORS = {
  BUY:   { bg: "#10b98118", text: "#10b981", icon: "▲" },
  WATCH: { bg: "#fbbf2418", text: "#fbbf24", icon: "◎" },
  HOLD:  { bg: "#6b728018", text: "#6b7280", icon: "—" },
  SELL:  { bg: "#ef444418", text: "#ef4444", icon: "▼" },
};

const RISK_COLORS = {
  high:   "#ef4444",
  medium: "#fbbf24",
  low:    "#10b981",
};

/**
 * @param {object} props
 * @param {object[]} props.recommendations
 * @param {object}   [props.sectorColors]
 * @param {string}   [props.title]
 */
export default function RecommendationsPanel({
  recommendations = [],
  sectorColors = {},
  title = "AI Recommendations",
}) {
  const [expanded, setExpanded] = useState(null);

  if (recommendations.length === 0) {
    return (
      <div style={styles.empty}>
        No recommendations available. Refresh data to generate insights.
      </div>
    );
  }

  return (
    <div>
      {title && (
        <div style={styles.sectionTitle}>{title}</div>
      )}

      {recommendations.map((rec, i) => {
        const ac = ACTION_COLORS[rec.action] ?? ACTION_COLORS.HOLD;
        const sc = sectorColors[rec.sector] ?? "#818cf8";
        const isOpen = expanded === i;

        return (
          <div
            key={rec.ticker ?? i}
            onClick={() => setExpanded(isOpen ? null : i)}
            style={{
              ...styles.card,
              borderLeft: `3px solid ${ac.text}`,
              cursor: "pointer",
            }}
          >
            {/* Header row */}
            <div style={styles.headerRow}>
              <div style={styles.tickerBlock}>
                <span style={{ ...styles.ticker, color: sc }}>{rec.ticker}</span>
                <span style={styles.company}>{rec.company}</span>
              </div>

              <div style={styles.badgeRow}>
                {rec.riskLevel && (
                  <span style={{
                    ...styles.badge,
                    background: `${RISK_COLORS[rec.riskLevel]}18`,
                    color: RISK_COLORS[rec.riskLevel],
                    marginRight: 6,
                  }}>
                    {rec.riskLevel.toUpperCase()} RISK
                  </span>
                )}
                <span style={{ ...styles.badge, background: ac.bg, color: ac.text }}>
                  {ac.icon} {rec.action}
                </span>
              </div>
            </div>

            {/* Sector chip */}
            <span style={{
              ...styles.sectorChip,
              background: `${sc}18`,
              color: sc,
              borderColor: `${sc}30`,
            }}>
              {rec.sector}
            </span>

            {/* Rationale (always visible) */}
            {rec.rationale && (
              <div style={styles.rationale}>{rec.rationale}</div>
            )}

            {/* Expanded detail */}
            {isOpen && (
              <div style={styles.detail}>
                {rec.timeframe && (
                  <div style={styles.detailRow}>
                    <span style={styles.detailLabel}>Timeframe</span>
                    <span style={styles.detailValue}>{rec.timeframe}</span>
                  </div>
                )}
                {rec.priceTarget && rec.priceTarget !== "N/A" && (
                  <div style={styles.detailRow}>
                    <span style={styles.detailLabel}>Price Target</span>
                    <span style={styles.detailValue}>{rec.priceTarget}</span>
                  </div>
                )}
                {rec.confidence && (
                  <div style={styles.detailRow}>
                    <span style={styles.detailLabel}>Confidence</span>
                    <span style={styles.detailValue}>{rec.confidence}</span>
                  </div>
                )}
                {rec.catalysts?.length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    <div style={styles.detailLabel}>Catalysts</div>
                    {rec.catalysts.map((c, ci) => (
                      <div key={ci} style={styles.catalyst}>• {c}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div style={styles.expandHint}>{isOpen ? "▲ less" : "▼ more"}</div>
          </div>
        );
      })}
    </div>
  );
}

/* ─── Styles ─────────────────────────────────────────────────────────────── */

const styles = {
  empty: {
    padding: 20,
    textAlign: "center",
    color: "#4b5563",
    fontSize: 12,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: 700,
    color: "#6b7280",
    textTransform: "uppercase",
    letterSpacing: "1px",
    marginBottom: 10,
  },
  card: {
    background: "#111118",
    borderRadius: 10,
    padding: "12px 14px",
    border: "1px solid #1a1a2e",
    marginBottom: 8,
    transition: "background 0.15s",
  },
  headerRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  tickerBlock: {
    display: "flex",
    alignItems: "baseline",
    gap: 6,
  },
  ticker: {
    fontSize: 15,
    fontWeight: 800,
  },
  company: {
    fontSize: 10,
    color: "#4b5563",
  },
  badgeRow: {
    display: "flex",
    alignItems: "center",
  },
  badge: {
    fontSize: 9,
    padding: "2px 7px",
    borderRadius: 4,
    fontWeight: 700,
    letterSpacing: "0.5px",
  },
  sectorChip: {
    display: "inline-block",
    fontSize: 8,
    padding: "2px 7px",
    borderRadius: 3,
    fontWeight: 600,
    border: "1px solid",
    marginBottom: 8,
  },
  rationale: {
    fontSize: 11,
    color: "#9ca3af",
    lineHeight: 1.5,
  },
  detail: {
    marginTop: 10,
    borderTop: "1px solid #1a1a2e",
    paddingTop: 10,
  },
  detailRow: {
    display: "flex",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  detailLabel: {
    fontSize: 9,
    color: "#4b5563",
    textTransform: "uppercase",
    letterSpacing: "0.5px",
  },
  detailValue: {
    fontSize: 10,
    color: "#e5e7eb",
    fontWeight: 600,
  },
  catalyst: {
    fontSize: 10,
    color: "#6b7280",
    marginTop: 3,
    lineHeight: 1.4,
  },
  expandHint: {
    fontSize: 9,
    color: "#374151",
    textAlign: "right",
    marginTop: 6,
  },
};

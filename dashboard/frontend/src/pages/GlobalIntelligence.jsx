import { useEffect, useMemo, useState } from "react";
import Plot from "react-plotly.js";
import { Globe2, TrendingUp, TrendingDown, Minus, RefreshCw } from "lucide-react";
import { getTimeseries } from "../services/api";

const METRICS = [
  { id: "gdp_pc", label: "GDP per capita", unit: "USD/person", mode: "derived" },
  { id: "gdp_growth_pct", label: "GDP growth", unit: "%", mode: "difference" },
  { id: "research_spending_gdp_pct", label: "R&D expenditure", unit: "% of GDP", mode: "difference" },
  { id: "merchandise_exports_usd", label: "Merchandise exports", unit: "USD", mode: "percent" },
  { id: "merchandise_imports_usd", label: "Merchandise imports", unit: "USD", mode: "percent" },
  { id: "trade_openness", label: "Trade openness", unit: "% of GDP", mode: "difference", derived: true },
  { id: "patent_applications_per_million", label: "Patents per million", unit: "per million", mode: "percent" },
  { id: "scientific_publications_per_million", label: "Publications per million", unit: "per million", mode: "percent" },
];

const PERIODS = [
  { label: "1990–2024", start: 1990, end: 2024 },
  { label: "2000–2010", start: 2000, end: 2010 },
  { label: "2010–2020", start: 2010, end: 2020 },
  { label: "2020–2024", start: 2020, end: 2024 },
];

const COLORS = {
  panel: "#101827",
  border: "rgba(148,170,200,.16)",
  muted: "#8291a8",
  text: "#dce8f3",
  cyan: "#38d9e8",
  green: "#53d6a0",
  red: "#ff7585",
  gold: "#e5bd69",
};

const validRows = (data) =>
  (Array.isArray(data) ? data : []).filter(
    (r) =>
      r.quality_status === "VALID" &&
      r.iso_alpha3 &&
      r.value !== null &&
      r.value !== undefined &&
      Number.isFinite(Number(r.value))
  );

const groupByCountry = (rows) => {
  const groups = new Map();
  rows.forEach((row) => {
    if (!groups.has(row.entity_id)) groups.set(row.entity_id, []);
    groups.get(row.entity_id).push(row);
  });
  return groups;
};

const compact = (value) => {
  if (!Number.isFinite(Number(value))) return "—";
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(Number(value));
};

const pct = (value) =>
  `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;

function Panel({ title, subtitle, children, style = {} }) {
  return (
    <section className="panel chart-panel" style={{ minWidth: 0, ...style }}>
      <div className="chart-header">
        <div className="chart-title">{title}</div>
        {subtitle && <div className="chart-subtitle">{subtitle}</div>}
      </div>
      {children}
    </section>
  );
}

export default function GlobalIntelligence() {
  const [metric, setMetric] = useState("gdp_pc");
  const [periodIndex, setPeriodIndex] = useState(0);
  const [limit, setLimit] = useState(10);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);

  const selectedMetric = METRICS.find((m) => m.id === metric);
  const period = PERIODS[periodIndex];

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    setSelected(null);

    const options = { startYear: period.start, endYear: period.end };

    async function load() {
      try {
        let result = [];

        if (metric === "gdp_pc") {
          const [gdp, population] = await Promise.all([
            getTimeseries("gdp_current_usd", options),
            getTimeseries("population", options),
          ]);
          result = deriveRatio(validRows(gdp.data), validRows(population.data));
        } else if (metric === "trade_openness") {
          const [exports, imports, gdp] = await Promise.all([
            getTimeseries("merchandise_exports_usd", options),
            getTimeseries("merchandise_imports_usd", options),
            getTimeseries("gdp_current_usd", options),
          ]);
          result = deriveTrade(
            validRows(exports.data),
            validRows(imports.data),
            validRows(gdp.data)
          );
        } else {
          const response = await getTimeseries(metric, options);
          result = validRows(response.data);
        }

        if (alive) setRecords(result);
      } catch (e) {
        if (alive) {
          setRecords([]);
          setError(
            e.response?.data?.detail ||
              e.message ||
              "Unable to load country data."
          );
        }
      } finally {
        if (alive) setLoading(false);
      }
    }

    load();
    return () => {
      alive = false;
    };
  }, [metric, period.start, period.end]);

  const countries = useMemo(() => {
    const groups = groupByCountry(records);
    const output = [];

    for (const rows of groups.values()) {
      const sorted = [...rows].sort((a, b) => Number(a.year) - Number(b.year));
      if (sorted.length < 2) continue;

      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      const startValue = Number(first.value);
      const endValue = Number(last.value);
      if (!Number.isFinite(startValue) || !Number.isFinite(endValue)) continue;

      let change;
      if (selectedMetric.mode === "difference") {
        change = endValue - startValue;
      } else {
        if (startValue === 0) continue;
        change = ((endValue - startValue) / Math.abs(startValue)) * 100;
      }

      output.push({
        country: last.country_name,
        iso: last.iso_alpha3,
        startYear: Number(first.year),
        endYear: Number(last.year),
        startValue,
        endValue,
        change,
        observations: sorted.length,
      });
    }

    return output.sort((a, b) => b.change - a.change).map((row, i) => ({
      ...row,
      rank: i + 1,
    }));
  }, [records, selectedMetric]);

  const ranked = countries.slice(0, limit);
  const positive = countries.filter((c) => c.change > 0.000001).length;
  const negative = countries.filter((c) => c.change < -0.000001).length;
  const unchanged = countries.length - positive - negative;

  const maxAbs = useMemo(() => {
    const values = countries.map((c) => Math.abs(c.change)).sort((a, b) => a - b);
    return Math.max(values[Math.floor(Math.max(0, values.length - 1) * 0.95)] || 1, 0.0001);
  }, [countries]);

  const mapData = useMemo(() => [{
    type: "choropleth",
    locationmode: "ISO-3",
    locations: countries.map((c) => c.iso),
    z: countries.map((c) => Math.max(-maxAbs, Math.min(maxAbs, c.change))),
    customdata: countries.map((c) => [
      c.country, c.startValue, c.endValue, c.startYear, c.endYear,
      c.change, c.rank, c.observations,
    ]),
    zmin: -maxAbs,
    zmax: maxAbs,
    zmid: 0,
    colorscale: [
      [0, "#b64d5d"],
      [0.42, "#743d50"],
      [0.5, "#273447"],
      [0.58, "#176b5b"],
      [1, "#53d6a0"],
    ],
    marker: { line: { color: "#263b50", width: 0.45 } },
    colorbar: {
      title: { text: selectedMetric.mode === "difference" ? "Change (pp / units)" : "Change (%)", font: { color: "#a9bacb", size: 10 } },
      tickfont: { color: "#91a4b8", size: 9 },
      outlinewidth: 0,
      thickness: 10,
      len: 0.72,
      bgcolor: "rgba(0,0,0,0)",
    },
    hovertemplate:
      "<b>%{customdata[0]}</b><br>" +
      "Start: %{customdata[3]} · %{customdata[1]:,.3s}<br>" +
      "End: %{customdata[4]} · %{customdata[2]:,.3s}<br>" +
      "Change: %{customdata[5]:+.2f}<br>" +
      "Observations: %{customdata[7]}<extra></extra>",
  }], [countries, maxAbs, selectedMetric]);

  const mapLayout = {
    autosize: true,
    height: 465,
    margin: { t: 4, r: 4, b: 4, l: 4 },
    paper_bgcolor: "rgba(0,0,0,0)",
    plot_bgcolor: "rgba(0,0,0,0)",
    font: { color: COLORS.text },
    geo: {
      scope: "world",
      projection: { type: "orthographic", rotation: { lon: 0, lat: 10 } },
      showframe: false,
      showcoastlines: false,
      showcountries: true,
      countrycolor: "#263b50",
      countrywidth: 0.5,
      showland: true,
      landcolor: "#101e2d",
      showocean: true,
      oceancolor: "#091522",
      showlakes: true,
      lakecolor: "#091522",
      bgcolor: "rgba(0,0,0,0)",
    },
  };

  const barData = [{
    type: "bar",
    orientation: "h",
    y: [...ranked].reverse().map((c) => c.country),
    x: [...ranked].reverse().map((c) => c.change),
    marker: {
      color: [...ranked].reverse().map((c) =>
        c.change > 0 ? COLORS.green : c.change < 0 ? COLORS.red : COLORS.muted
      ),
      line: { width: 0 },
    },
    customdata: [...ranked].reverse().map((c) => [
      c.startYear, c.endYear, c.startValue, c.endValue, c.observations,
    ]),
    hovertemplate:
      "<b>%{y}</b><br>Change: %{x:.2f}<br>" +
      "Start: %{customdata[0]} · %{customdata[2]:,.3s}<br>" +
      "End: %{customdata[1]} · %{customdata[3]:,.3s}<extra></extra>",
  }];

  const barLayout = {
    autosize: true,
    height: Math.max(340, ranked.length * 34 + 70),
    margin: { t: 8, r: 24, b: 48, l: 120 },
    paper_bgcolor: "rgba(0,0,0,0)",
    plot_bgcolor: "rgba(0,0,0,0)",
    font: { color: "#a9bacb", size: 10 },
    xaxis: {
      zeroline: true,
      zerolinecolor: "#718096",
      gridcolor: "rgba(148,170,200,.12)",
      title: selectedMetric.mode === "difference" ? "Change (percentage points / units)" : "Change (%)",
    },
    yaxis: { automargin: true, gridcolor: "rgba(0,0,0,0)" },
    showlegend: false,
  };

  function deriveRatio(gdpRows, populationRows) {
    const pop = new Map(populationRows.map((r) => [`${r.entity_id}|${r.year}`, r]));
    return gdpRows.flatMap((r) => {
      const p = pop.get(`${r.entity_id}|${r.year}`);
      if (!p || Number(p.value) <= 0) return [];
      return [{
        ...r,
        value: Number(r.value) / Number(p.value),
      }];
    });
  }

  function deriveTrade(exportRows, importRows, gdpRows) {
    const ex = new Map(exportRows.map((r) => [`${r.entity_id}|${r.year}`, r]));
    const im = new Map(importRows.map((r) => [`${r.entity_id}|${r.year}`, r]));
    return gdpRows.flatMap((r) => {
      const key = `${r.entity_id}|${r.year}`;
      const e = ex.get(key);
      const i = im.get(key);
      if (!e || !i || Number(r.value) <= 0) return [];
      return [{
        ...r,
        value: ((Number(e.value) + Number(i.value)) / Number(r.value)) * 100,
      }];
    });
  }

  const controlStyle = {
    background: "#111e2c",
    color: "#dce8f3",
    border: "1px solid #30445a",
    borderRadius: 6,
    padding: "9px 12px",
    fontSize: 12,
    outline: "none",
    minWidth: 160,
  };

  const selectedCountry = countries.find((c) => c.iso === selected);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section className="panel chart-panel">
        <div className="chart-header" style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 14 }}>
          <div>
            <div className="chart-title" style={{ display: "flex", alignItems: "center", gap: 9 }}>
              <Globe2 size={19} color={COLORS.cyan} />
              Global performance explorer
            </div>
            <div className="chart-subtitle">
              Country-level change · actual observations · 1990–2024
            </div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <label style={{ display: "grid", gap: 5 }}>
              <span className="chart-subtitle">INDICATOR</span>
              <select value={metric} onChange={(e) => setMetric(e.target.value)} style={controlStyle}>
                {METRICS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </label>
            <label style={{ display: "grid", gap: 5 }}>
              <span className="chart-subtitle">PERIOD</span>
              <select value={periodIndex} onChange={(e) => setPeriodIndex(Number(e.target.value))} style={controlStyle}>
                {PERIODS.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}
              </select>
            </label>
            <label style={{ display: "grid", gap: 5 }}>
              <span className="chart-subtitle">RANKING SIZE</span>
              <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} style={controlStyle}>
                {[5, 10, 20].map((n) => <option key={n} value={n}>Top {n}</option>)}
              </select>
            </label>
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 18, padding: "12px 4px", borderTop: `1px solid ${COLORS.border}`, borderBottom: `1px solid ${COLORS.border}` }}>
          <span style={{ color: COLORS.green, fontSize: 11 }}>● {positive} increased</span>
          <span style={{ color: COLORS.red, fontSize: 11 }}>● {negative} decreased</span>
          <span style={{ color: COLORS.muted, fontSize: 11 }}>● {unchanged} unchanged</span>
          <span style={{ color: COLORS.muted, fontSize: 11 }}>{countries.length} countries with comparable observations</span>
        </div>

        {loading ? (
          <div className="loading-state" style={{ minHeight: 420 }}>
            <RefreshCw size={16} /> Loading country observations…
          </div>
        ) : error ? (
          <div className="error-state" style={{ padding: 24 }}>{error}</div>
        ) : countries.length === 0 ? (
          <div className="loading-state" style={{ minHeight: 300 }}>No comparable country observations found for this selection.</div>
        ) : (
          <>
            <Plot
              data={mapData}
              layout={mapLayout}
              config={{ responsive: true, displayModeBar: false, scrollZoom: false }}
              style={{ width: "100%", height: 465 }}
              useResizeHandler
              onClick={(event) => {
                const iso = event?.points?.[0]?.location;
                if (iso) setSelected(iso);
              }}
            />
            <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center", color: COLORS.muted, fontSize: 10, borderTop: `1px solid ${COLORS.border}`, paddingTop: 10 }}>
              <span><span style={{ color: COLORS.red }}>■</span> Decline</span>
              <span><span style={{ color: COLORS.muted }}>■</span> Little/no change</span>
              <span><span style={{ color: COLORS.green }}>■</span> Growth</span>
              <span style={{ marginLeft: "auto" }}>Hover for values · Click a country for details</span>
            </div>
          </>
        )}
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 430px), 1fr))", gap: 16, alignItems: "start" }}>
        <Panel title={`Top ${limit} · ${selectedMetric.label}`} subtitle={`${period.label} · ranked by change`}>
          {loading ? (
            <div className="loading-state" style={{ minHeight: 280 }}>Calculating country rankings…</div>
          ) : countries.length ? (
            <Plot
              data={barData}
              layout={barLayout}
              config={{ responsive: true, displayModeBar: false }}
              style={{ width: "100%", height: barLayout.height }}
              useResizeHandler
              onClick={(event) => {
                const name = event?.points?.[0]?.y;
                const match = countries.find((c) => c.country === name);
                if (match) setSelected(match.iso);
              }}
            />
          ) : (
            <div className="loading-state" style={{ minHeight: 250 }}>No ranking data available.</div>
          )}
        </Panel>

        <Panel title="Country intelligence" subtitle="Select a country on the globe or ranking chart">
          {selectedCountry ? (
            <div style={{ padding: "8px 2px", display: "grid", gap: 16 }}>
              <div>
                <div style={{ color: COLORS.muted, fontSize: 10, letterSpacing: 1.2 }}>{selectedCountry.iso} · GLOBAL RANK #{selectedCountry.rank}</div>
                <div style={{ fontSize: 25, fontWeight: 650, marginTop: 5 }}>{selectedCountry.country}</div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="panel" style={{ padding: 14 }}>
                  <div className="chart-subtitle">START · {selectedCountry.startYear}</div>
                  <div style={{ fontSize: 19, marginTop: 6 }}>{compact(selectedCountry.startValue)}</div>
                </div>
                <div className="panel" style={{ padding: 14 }}>
                  <div className="chart-subtitle">END · {selectedCountry.endYear}</div>
                  <div style={{ fontSize: 19, marginTop: 6 }}>{compact(selectedCountry.endValue)}</div>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {selectedCountry.change > 0 ? <TrendingUp color={COLORS.green} /> : selectedCountry.change < 0 ? <TrendingDown color={COLORS.red} /> : <Minus color={COLORS.muted} />}
                <div>
                  <div style={{ fontSize: 22, fontWeight: 650, color: selectedCountry.change > 0 ? COLORS.green : selectedCountry.change < 0 ? COLORS.red : COLORS.muted }}>
                    {selectedMetric.mode === "difference" ? `${selectedCountry.change > 0 ? "+" : ""}${selectedCountry.change.toFixed(2)}` : pct(selectedCountry.change)}
                  </div>
                  <div className="chart-subtitle">{selectedMetric.mode === "difference" ? "Absolute change in indicator units" : "Percentage change over period"}</div>
                </div>
              </div>
              <div className="chart-subtitle">{selectedCountry.observations} valid observations in selected period. First and last available observations are compared.</div>
              <button className="primary-button" onClick={() => setSelected(null)}>Clear country selection</button>
            </div>
          ) : (
            <div className="loading-state" style={{ minHeight: 250, textAlign: "center", padding: 24 }}>
              <Globe2 size={25} color={COLORS.cyan} />
              Choose a country to inspect its start value, end value, change and rank.
            </div>
          )}
        </Panel>
      </div>

      <Panel title="How to read this analysis" subtitle="Definitions and interpretation">
        <div style={{ color: COLORS.muted, fontSize: 12, lineHeight: 1.8, padding: "4px 2px" }}>
          <p><strong style={{ color: COLORS.text }}>Green / red:</strong> The selected indicator increased or decreased between each country's first and last available valid observations in the chosen period.</p>
          <p><strong style={{ color: COLORS.text }}>GDP per capita:</strong> Calculated as current-price GDP divided by population. This is nominal USD per person, not inflation-adjusted real income.</p>
          <p><strong style={{ color: COLORS.text }}>R&D and GDP growth:</strong> Displayed as the difference between endpoint values, in percentage points. Other indicators display percentage change.</p>
          <p><strong style={{ color: COLORS.text }}>Coverage:</strong> Countries with fewer than two valid observations are excluded. Different countries may have different endpoint years.</p>
          <p><strong style={{ color: COLORS.text }}>Interpretation:</strong> This page measures change over time. It does not establish that a change in one indicator caused a change in another.</p>
        </div>
      </Panel>
    </div>
  );
}

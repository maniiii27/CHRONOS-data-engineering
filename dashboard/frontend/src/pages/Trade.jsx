import { useEffect, useMemo, useState } from "react";
import Plot from "react-plotly.js";
import CountryPicker from "../components/CountryPicker";
import { ArrowLeftRight, TrendingUp, Globe2, RefreshCw } from "lucide-react";
import { getTimeseries } from "../services/api";

const IDS = {
  exports: "merchandise_exports_usd",
  imports: "merchandise_imports_usd",
  gdp: "gdp_current_usd",
};

const COLORS = ["#38d9e8", "#e5bd69", "#638bff", "#53d6a0", "#ff7585",
  "#b99aff", "#f59e67", "#7dd3fc", "#f0abfc", "#a3e635"];

const valid = r =>
  String(r.quality_status).toUpperCase() === "VALID" &&
  r.value !== null && Number.isFinite(Number(r.value));

const baseLayout = {
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#a9b8cc", family: "DM Sans, sans-serif", size: 11 },
  margin: { l: 70, r: 25, t: 20, b: 55 },
  xaxis: { gridcolor: "rgba(148,170,200,.12)" },
  yaxis: { gridcolor: "rgba(148,170,200,.12)" },
  legend: { orientation: "h", y: -0.22 },
  hovermode: "x unified",
};

const controlStyle = {
  background: "#0b1422", border: "1px solid rgba(148,170,200,.22)",
  borderRadius: 7, color: "#e8edf5", padding: "9px 11px",
  font: "12px 'DM Sans', sans-serif",
};

function Panel({ title, subtitle, children }) {
  return (
    <section className="panel chart-panel" style={{ minWidth: 0 }}>
      <div className="chart-header">
        <div>
          <div className="chart-title">{title}</div>
          <div className="chart-subtitle">{subtitle}</div>
        </div>
        <ArrowLeftRight size={18} color="#38d9e8" />
      </div>
      {children}
    </section>
  );
}

export default function Trade() {
  const [data, setData] = useState({});
  const [countries, setCountries] = useState([]);
  const [selected, setSelected] = useState([]);
  const [start, setStart] = useState(1990);
  const [end, setEnd] = useState(2024);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadData() {
    setLoading(true);
    setError("");
    try {
      const [e, i, g] = await Promise.all([
        getTimeseries(IDS.exports, { startYear: 1990, endYear: 2024 }),
        getTimeseries(IDS.imports, { startYear: 1990, endYear: 2024 }),
        getTimeseries(IDS.gdp, { startYear: 1990, endYear: 2024 }),
      ]);

      const next = {
        exports: (Array.isArray(e.data) ? e.data : []).filter(valid),
        imports: (Array.isArray(i.data) ? i.data : []).filter(valid),
        gdp: (Array.isArray(g.data) ? g.data : []).filter(valid),
      };

      const latestExportsYear = Math.max(...next.exports.map(r => Number(r.year)));
      const export2024 = next.exports.filter(r => Number(r.year) === latestExportsYear);
      const top = [...export2024]
        .sort((a, b) => Number(b.value) - Number(a.value))
        .slice(0, 10);

      const options = [...new Map(
        [...next.exports, ...next.imports, ...next.gdp].map(r => [
          r.iso_alpha3, { code: r.iso_alpha3, name: r.country_name }
        ])
      ).values()].sort((a, b) => a.name.localeCompare(b.name));

      setData(next);
      setCountries(options);
      setSelected(top.map(r => r.iso_alpha3).filter(Boolean));
    } catch (e) {
      console.error(e);
      setError(e.response?.data?.detail || e.message || "Could not load trade data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, []);

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const matched = useMemo(() => {
    const makeMap = rows => new Map(
      rows.filter(r => selectedSet.has(r.iso_alpha3) &&
        Number(r.year) >= start && Number(r.year) <= end)
        .map(r => [`${r.iso_alpha3}|${r.year}`, r])
    );

    const ex = makeMap(data.exports || []);
    const im = makeMap(data.imports || []);
    const gd = makeMap(data.gdp || []);
    const keys = [...ex.keys()].filter(k => im.has(k) && gd.has(k));

    return keys.map(key => {
      const a = ex.get(key);
      const b = im.get(key);
      const c = gd.get(key);
      return {
        code: a.iso_alpha3,
        country: a.country_name,
        year: Number(a.year),
        exports: Number(a.value),
        imports: Number(b.value),
        gdp: Number(c.value),
        balance: Number(a.value) - Number(b.value),
        openness: c.value > 0
          ? (Number(a.value) + Number(b.value)) / Number(c.value) * 100
          : null,
      };
    }).filter(r => Number.isFinite(r.openness));
  }, [data, selectedSet, start, end]);

  function traces(field, format = "money") {
    return selected.map((code, index) => {
      const rows = matched.filter(r => r.code === code)
        .sort((a, b) => a.year - b.year);
      return {
        x: rows.map(r => r.year),
        y: rows.map(r => r[field]),
        name: rows[0]?.country || code,
        type: "scatter",
        mode: "lines",
        connectgaps: false,
        line: { width: 2.5, color: COLORS[index % COLORS.length] },
        hovertemplate: format === "percent"
          ? "%{x}: %{y:.2f}%<extra>%{fullData.name}</extra>"
          : "%{x}: %{y:,.3s}<extra>%{fullData.name}</extra>",
      };
    }).filter(t => t.x.length);
  }

  const totalValid = Object.values(data).reduce((n, rows) => n + rows.length, 0);

  function renderChart(field, title, percent = false) {
    const chartTraces = traces(field, percent ? "percent" : "money");
    return chartTraces.length ? (
      <Plot
        data={chartTraces}
        layout={{
          ...baseLayout, autosize: true, height: 390,
          xaxis: { ...baseLayout.xaxis, title: "Year", dtick: 5 },
          yaxis: {
            ...baseLayout.yaxis,
            title: percent ? "Percentage (%)" : "US dollars",
            tickformat: percent ? ".1f" : "~s",
            zeroline: field === "balance",
            zerolinecolor: "rgba(229,189,105,.5)",
          },
        }}
        config={{ responsive: true, displaylogo: false }}
        useResizeHandler
        style={{ width: "100%", height: 390 }}
      />
    ) : <div className="chart-placeholder">No exact-year matched valid observations for this selection.</div>;
  }

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <section className="panel" style={{ padding: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 15, flexWrap: "wrap", alignItems: "center" }}>
          <div>
            <div className="eyebrow">INTERNATIONAL COMMERCE ENGINE</div>
            <div className="chart-title" style={{ fontSize: 17, marginTop: 7 }}>Follow the movement of global trade</div>
            <div className="chart-subtitle">Merchandise trade · exact-year matching · valid source observations</div>
          </div>
          <button className="primary-button" onClick={loadData} disabled={loading}>
            <RefreshCw size={13} /> {loading ? "Loading…" : "Refresh data"}
          </button>
        </div>

        <div style={{ display: "flex", gap: 20, flexWrap: "wrap", marginTop: 22 }}>
          <label style={{ display: "grid", gap: 7, fontSize: 11, color: "#9aabc0" }}>
            START YEAR
            <input type="number" min="1990" max={end} value={start}
              onChange={e => setStart(Math.min(Number(e.target.value), end))}
              style={controlStyle} />
          </label>
          <label style={{ display: "grid", gap: 7, fontSize: 11, color: "#9aabc0" }}>
            END YEAR
            <input type="number" min={start} max="2024" value={end}
              onChange={e => setEnd(Math.max(Number(e.target.value), start))}
              style={controlStyle} />
          </label>
          <div style={{ display: "grid", gap: 7, minWidth: 260 }}>
  <div style={{ fontSize: 11, color: "#9aabc0" }}>COUNTRY SELECTION</div>
  <CountryPicker countries={countries} selected={selected} onChange={setSelected} />
</div>
        </div>
        <div style={{ color: "#74869d", fontSize: 10, marginTop: 10 }}>
          Initial selection: Top 10 countries by valid 2024 merchandise exports. Derived metrics require valid observations for all required indicators in the same country and year.
        </div>
      </section>

      {error && <section className="panel error-state">{error}</section>}
      {loading && <section className="panel loading-state">Loading trade observations from CHRONOS…</section>}

      {!loading && !error && <>
        <div className="kpi-grid">
          <div className="panel kpi">
            <div className="kpi-label">VALID SOURCE OBSERVATIONS</div>
            <div className="kpi-value accent-cyan">{totalValid.toLocaleString("en-US")}</div>
            <div className="kpi-foot">Exports, imports and real GDP</div>
            <Globe2 size={19} style={iconStyle} />
          </div>
          <div className="panel kpi">
            <div className="kpi-label">EXACT-YEAR MATCHED RECORDS</div>
            <div className="kpi-value accent-gold">{matched.length.toLocaleString("en-US")}</div>
            <div className="kpi-foot">Country-year combinations</div>
            <ArrowLeftRight size={19} style={iconStyle} />
          </div>
          <div className="panel kpi">
            <div className="kpi-label">COUNTRIES SELECTED</div>
            <div className="kpi-value accent-blue">{selected.length}</div>
            <div className="kpi-foot">{start}–{end} comparison window</div>
            <TrendingUp size={19} style={iconStyle} />
          </div>
        </div>

        <Panel title="Merchandise Exports vs Imports" subtitle="Annual trade flows · US dollars">
          {(() => {
            const exportTraces = traces("exports").map(t => ({ ...t, name: `${t.name} · Exports` }));
            const importTraces = traces("imports").map(t => ({
              ...t, name: `${t.name} · Imports`,
              line: { ...t.line, dash: "dash" },
            }));
            return exportTraces.length && importTraces.length ? (
              <Plot data={[...exportTraces, ...importTraces]}
                layout={{ ...baseLayout, autosize: true, height: 390,
                  xaxis: { ...baseLayout.xaxis, title: "Year", dtick: 5 },
                  yaxis: { ...baseLayout.yaxis, title: "US dollars", tickformat: "~s" } }}
                config={{ responsive: true, displaylogo: false }}
                useResizeHandler style={{ width: "100%", height: 390 }} />
            ) : <div className="chart-placeholder">No matched export/import observations for this selection.</div>;
          })()}
        </Panel>

        <Panel title="Trade Surplus vs Deficit" subtitle="Derived as merchandise exports minus merchandise imports">
          {renderChart("balance", "Trade balance")}
        </Panel>

        <Panel title="Merchandise Trade Openness" subtitle="Derived as (exports + imports) ÷ real GDP × 100">
          {renderChart("openness", "Trade openness", true)}
        </Panel>

        <div className="race-disclaimer">
          Trade balance and openness are calculated only where exports, imports and real GDP are all VALID for the same country and year. Openness uses current-USD GDP as the denominator. Missing values are not imputed. Trade openness is a merchandise-trade measure, not total trade in services and goods.
        </div>
      </>}
    </div>
  );
}

const iconStyle = { position: "absolute", right: 18, top: 18, opacity: .35 };

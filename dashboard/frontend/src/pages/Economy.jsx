import { useEffect, useMemo, useState } from "react";
import Plot from "react-plotly.js";
import CountryPicker from "../components/CountryPicker";
import { Activity, TrendingUp, Globe2, RefreshCw } from "lucide-react";
import { getTimeseries } from "../services/api";

const INDICATORS = [
  { id: "gdp_constant_2020_usd", title: "Real GDP Leadership", subtitle: "GDP at constant 2020 US dollars", format: "money" },
  { id: "gdp_per_capita_constant_2020_usd", title: "Real GDP Per Capita", subtitle: "Constant 2020 US dollars per person", format: "money" },
  { id: "gdp_growth_pct", title: "Real GDP Growth", subtitle: "Annual percentage growth", format: "percent" },
];

const valid = row =>
  String(row.quality_status).toUpperCase() === "VALID" &&
  row.value !== null &&
  Number.isFinite(Number(row.value));

const layoutBase = {
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#a9b8cc", family: "DM Sans, sans-serif", size: 11 },
  margin: { l: 65, r: 25, t: 20, b: 55 },
  xaxis: { gridcolor: "rgba(148,170,200,.12)", zerolinecolor: "rgba(148,170,200,.2)" },
  yaxis: { gridcolor: "rgba(148,170,200,.12)", zerolinecolor: "rgba(148,170,200,.2)" },
  legend: { orientation: "h", y: -0.22 },
  hovermode: "x unified",
};

const palette = [
  "#38d9e8", "#e5bd69", "#638bff", "#53d6a0", "#ff7585",
  "#b99aff", "#f59e67", "#7dd3fc", "#f0abfc", "#a3e635",
];

function ChartPanel({ title, subtitle, icon: Icon, children }) {
  return (
    <section className="panel chart-panel" style={{ minWidth: 0 }}>
      <div className="chart-header">
        <div>
          <div className="chart-title">{title}</div>
          <div className="chart-subtitle">{subtitle}</div>
        </div>
        <Icon size={18} color="#38d9e8" />
      </div>
      {children}
    </section>
  );
}

export default function Economy() {
  const [datasets, setDatasets] = useState({});
  const [countries, setCountries] = useState([]);
  const [selected, setSelected] = useState([]);
  const [startYear, setStartYear] = useState(1990);
  const [endYear, setEndYear] = useState(2024);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadData() {
    setLoading(true);
    setError("");
    try {
      const results = await Promise.all(
        INDICATORS.map(item =>
          getTimeseries(item.id, { startYear: 1990, endYear: 2024 })
        )
      );

      const next = {};
      INDICATORS.forEach((item, index) => {
        next[item.id] = Array.isArray(results[index].data)
          ? results[index].data.filter(valid)
          : [];
      });

      const gdp = next.gdp_constant_2020_usd;
      const latestGDPYear = Math.max(...gdp.map(row => Number(row.year)));
      const latestByCountry = new Map();

      gdp.forEach(row => {
        if (Number(row.year) !== latestGDPYear) return;
        latestByCountry.set(row.entity_id, row);
      });

      const topCountries = [...latestByCountry.values()]
        .sort((a, b) => Number(b.value) - Number(a.value))
        .slice(0, 10);

      const countryOptions = [...new Map(
        gdp.map(row => [row.iso_alpha3, {
          code: row.iso_alpha3,
          name: row.country_name,
          entityId: row.entity_id,
        }])
      ).values()].sort((a, b) => a.name.localeCompare(b.name));

      setDatasets(next);
      setCountries(countryOptions);
      setSelected(topCountries.map(row => row.iso_alpha3).filter(Boolean));
    } catch (e) {
      console.error(e);
      setError(e.response?.data?.detail || e.message || "Could not load economic data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, []);

  const selectedNames = useMemo(
    () => new Set(selected),
    [selected]
  );

  function chartData(indicatorId) {
    const rows = (datasets[indicatorId] || []).filter(row =>
      selectedNames.has(row.iso_alpha3) &&
      Number(row.year) >= startYear &&
      Number(row.year) <= endYear
    );

    return selected.map((code, index) => {
      const countryRows = rows
        .filter(row => row.iso_alpha3 === code)
        .sort((a, b) => Number(a.year) - Number(b.year));

      return {
        x: countryRows.map(row => Number(row.year)),
        y: countryRows.map(row => Number(row.value)),
        name: countryRows[0]?.country_name || code,
        type: "scatter",
        mode: "lines",
        connectgaps: false,
        line: { width: 2.5, color: palette[index % palette.length] },
        hovertemplate: "%{x}: %{y:,.3s}<extra>%{fullData.name}</extra>",
      };
    }).filter(trace => trace.x.length);
  }

  const totalValid = Object.values(datasets).reduce(
    (sum, rows) => sum + rows.length, 0
  );

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <section className="panel" style={{ padding: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 15, flexWrap: "wrap", alignItems: "center" }}>
          <div>
            <div className="eyebrow">ECONOMIC COMPARISON ENGINE</div>
            <div className="chart-title" style={{ fontSize: 17, marginTop: 7 }}>Explore the world's economic trajectory</div>
            <div className="chart-subtitle">Live observations · ranking-eligible countries · valid records only</div>
          </div>
          <button className="primary-button" onClick={loadData} disabled={loading}>
            <RefreshCw size={13} /> {loading ? "Loading…" : "Refresh data"}
          </button>
        </div>

        <div style={{ display: "flex", gap: 20, flexWrap: "wrap", marginTop: 22 }}>
          <label style={{ display: "grid", gap: 7, fontSize: 11, color: "#9aabc0" }}>
            START YEAR
            <input type="number" min="1990" max={endYear} value={startYear}
              onChange={e => setStartYear(Math.min(Number(e.target.value), endYear))}
              style={controlStyle} />
          </label>
          <label style={{ display: "grid", gap: 7, fontSize: 11, color: "#9aabc0" }}>
            END YEAR
            <input type="number" min={startYear} max="2024" value={endYear}
              onChange={e => setEndYear(Math.max(Number(e.target.value), startYear))}
              style={controlStyle} />
          </label>
          <div style={{ display: "grid", gap: 7, minWidth: 260 }}>
  <div style={{ fontSize: 11, color: "#9aabc0" }}>COUNTRY SELECTION</div>
  <CountryPicker countries={countries} selected={selected} onChange={setSelected} />
</div>
        </div>
        <div style={{ color: "#74869d", fontSize: 10, marginTop: 10 }}>
          Initial selection: Top 10 countries by valid 2024 real GDP. Change the selection to compare other countries.
        </div>
      </section>

      {error && <section className="panel error-state">{error}</section>}
      {loading && <section className="panel loading-state">Loading economic observations from CHRONOS…</section>}

      {!loading && !error && <>
        <div className="kpi-grid">
          <div className="panel kpi">
            <div className="kpi-label">VALID ECONOMIC OBSERVATIONS</div>
            <div className="kpi-value accent-cyan">{totalValid.toLocaleString("en-US")}</div>
            <div className="kpi-foot">Across three economic indicators</div>
            <Activity size={19} style={iconStyle} />
          </div>
          <div className="panel kpi">
            <div className="kpi-label">COUNTRIES SELECTED</div>
            <div className="kpi-value accent-gold">{selected.length}</div>
            <div className="kpi-foot">Comparison group</div>
            <Globe2 size={19} style={iconStyle} />
          </div>
          <div className="panel kpi">
            <div className="kpi-label">TIME WINDOW</div>
            <div className="kpi-value accent-blue">{endYear - startYear + 1}</div>
            <div className="kpi-foot">{startYear}–{endYear}</div>
            <TrendingUp size={19} style={iconStyle} />
          </div>
        </div>

        {INDICATORS.map(item => (
          <ChartPanel key={item.id} title={item.title} subtitle={item.subtitle} icon={TrendingUp}>
            {chartData(item.id).length ? (
              <Plot
                data={chartData(item.id)}
                layout={{
                  ...layoutBase,
                  autosize: true,
                  height: 390,
                  xaxis: { ...layoutBase.xaxis, title: "Year", dtick: 5 },
                  yaxis: {
                    ...layoutBase.yaxis,
                    title: item.format === "percent" ? "Annual growth (%)" : "US dollars",
                    tickformat: item.format === "percent" ? ".1f" : "~s",
                  },
                }}
                config={{ responsive: true, displaylogo: false, modeBarButtonsToRemove: ["lasso2d", "select2d"] }}
                useResizeHandler
                style={{ width: "100%", height: 390 }}
              />
            ) : (
              <div className="chart-placeholder">No valid observations for this selection and period.</div>
            )}
          </ChartPanel>
        ))}

        <div className="race-disclaimer">
          All charts use observations marked VALID by the source database. Missing values are not imputed. GDP-based country selection uses the 2024 real GDP observations.
        </div>
      </>}
    </div>
  );
}

const controlStyle = {
  background: "#0b1422",
  border: "1px solid rgba(148,170,200,.22)",
  borderRadius: 7,
  color: "#e8edf5",
  padding: "9px 11px",
  font: "12px 'DM Sans', sans-serif",
};

const iconStyle = {
  position: "absolute",
  right: 18,
  top: 18,
  opacity: .35,
};

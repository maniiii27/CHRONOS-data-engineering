import { useEffect, useMemo, useState } from "react";
import Plot from "react-plotly.js";
import { Activity, RefreshCw, TrendingUp, Info } from "lucide-react";
import { getTimeseries } from "../services/api";

const IDS = [
  "gdp_growth_pct",
  "research_spending_gdp_pct",
  "patent_applications_per_million",
  "scientific_publications_per_million",
  "merchandise_exports_usd",
  "merchandise_imports_usd",
  "gdp_current_usd",
  "population",
];

const LABELS = [
  "R&D investment",
  "Patent intensity",
  "Scientific output",
  "Trade openness",
  "Population scale",
];

const COLORS = ["#38d9e8", "#e5bd69", "#8ca8ff", "#53d6a0", "#b99aff"];

const valid = r =>
  String(r.quality_status).toUpperCase() === "VALID" &&
  r.value !== null && r.value !== "" &&
  Number.isFinite(Number(r.value));

function inverse(matrix) {
  const n = matrix.length;
  const a = matrix.map((row, i) => [
    ...row,
    ...Array.from({ length: n }, (_, j) => i === j ? 1 : 0),
  ]);

  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let r = i + 1; r < n; r++)
      if (Math.abs(a[r][i]) > Math.abs(a[pivot][i])) pivot = r;

    if (Math.abs(a[pivot][i]) < 1e-10) return null;
    [a[i], a[pivot]] = [a[pivot], a[i]];

    const divisor = a[i][i];
    for (let j = 0; j < 2 * n; j++) a[i][j] /= divisor;

    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const factor = a[r][i];
      for (let j = 0; j < 2 * n; j++)
        a[r][j] -= factor * a[i][j];
    }
  }
  return a.map(row => row.slice(n));
}

function fitModel(rows) {
  if (rows.length < 20) return null;

  const raw = rows.map(r => [
    r.rd, r.patents, r.publications, r.openness, Math.log10(r.population),
  ]);
  const y = rows.map(r => r.growth);
  const means = raw[0].map((_, j) =>
    raw.reduce((s, r) => s + r[j], 0) / raw.length
  );
  const sds = raw[0].map((_, j) => {
    const v = raw.reduce((s, r) => s + (r[j] - means[j]) ** 2, 0) / (raw.length - 1);
    return Math.sqrt(v);
  });
  const ym = y.reduce((a, b) => a + b, 0) / y.length;
  const ys = Math.sqrt(y.reduce((s, v) => s + (v - ym) ** 2, 0) / (y.length - 1));

  if (sds.some(v => !Number.isFinite(v) || v === 0) || !ys) return null;

  const X = raw.map(r => [1, ...r.map((v, j) => (v - means[j]) / sds[j])]);
  const Y = y.map(v => (v - ym) / ys);
  const p = X[0].length;
  const xtx = Array.from({ length: p }, () => Array(p).fill(0));
  const xty = Array(p).fill(0);

  X.forEach((row, i) => {
    for (let a = 0; a < p; a++) {
      xty[a] += row[a] * Y[i];
      for (let b = 0; b < p; b++) xtx[a][b] += row[a] * row[b];
    }
  });

  const inv = inverse(xtx);
  if (!inv) return null;

  const beta = inv.map(row => row.reduce((s, v, j) => s + v * xty[j], 0));
  const predicted = X.map(row => row.reduce((s, v, j) => s + v * beta[j], 0));
  const residuals = Y.map((v, i) => v - predicted[i]);
  const sse = residuals.reduce((s, v) => s + v * v, 0);
  const sst = Y.reduce((s, v) => s + v * v, 0);
  const r2 = 1 - sse / sst;
  const rmse = Math.sqrt(sse / rows.length) * ys;
  const sigma2 = sse / (rows.length - p);

  const drivers = LABELS.map((label, i) => {
    const se = Math.sqrt(Math.max(0, sigma2 * inv[i + 1][i + 1]));
    return {
      label,
      beta: beta[i + 1],
      low: beta[i + 1] - 1.96 * se,
      high: beta[i + 1] + 1.96 * se,
      se,
    };
  });

  return {
    r2, rmse, predicted: predicted.map(v => v * ys + ym),
    drivers, n: rows.length, countries: new Set(rows.map(r => r.country)).size,
  };
}

const layout = {
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#a9b8cc", family: "DM Sans, sans-serif", size: 11 },
  margin: { l: 145, r: 28, t: 18, b: 48 },
  xaxis: { gridcolor: "rgba(148,170,200,.12)", zerolinecolor: "rgba(148,170,200,.3)" },
  yaxis: { gridcolor: "rgba(148,170,200,.08)" },
  showlegend: false,
  autosize: true,
};

const config = { responsive: true, displayModeBar: false };

const fmt = v => Number.isFinite(v) ? v.toFixed(2) : "—";

export default function GDPImpact() {
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState("all");
  const [loadedAt, setLoadedAt] = useState(null);

  async function loadData() {
    setLoading(true);
    setError("");
    try {
      const next = {};
      for (let i = 0; i < IDS.length; i += 3) {
        const batch = IDS.slice(i, i + 3);
        const results = await Promise.all(
          batch.map(id => getTimeseries(id, { startYear: 1990, endYear: 2024 }))
        );
        batch.forEach((id, j) => {
          next[id] = (Array.isArray(results[j].data) ? results[j].data : []).filter(valid);
        });
      }
      setData(next);
      setLoadedAt(new Date());
    } catch (e) {
      console.error(e);
      setError(e.response?.data?.detail || e.message || "Unable to load model data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, []);

  const completeRows = useMemo(() => {
    const maps = {};
    IDS.forEach(id => {
      maps[id] = new Map((data[id] || []).map(r => [`${r.entity_id}|${r.year}`, r]));
    });
    if (!IDS.every(id => data[id])) return [];

    const rows = [];
    for (const [key, gdp] of maps.gdp_growth_pct) {
      const get = id => maps[id].get(key);
      const rd = get("research_spending_gdp_pct");
      const patents = get("patent_applications_per_million");
      const publications = get("scientific_publications_per_million");
      const exports = get("merchandise_exports_usd");
      const imports = get("merchandise_imports_usd");
      const nominal = get("gdp_current_usd");
      const population = get("population");

      if (![rd, patents, publications, exports, imports, nominal, population].every(Boolean)) continue;
      const values = [gdp, rd, patents, publications, exports, imports, nominal, population]
        .map(r => Number(r.value));
      if (!values.every(Number.isFinite) || values[6] <= 0 || values[7] <= 0) continue;

      rows.push({
        country: gdp.country_name,
        entity: gdp.entity_id,
        year: Number(gdp.year),
        growth: values[0],
        rd: values[1],
        patents: values[2],
        publications: values[3],
        openness: (values[4] + values[5]) / values[6] * 100,
        population: values[7],
      });
    }
    return rows;
  }, [data]);

  const rows = useMemo(() => {
    if (period === "early") return completeRows.filter(r => r.year <= 2004);
    if (period === "middle") return completeRows.filter(r => r.year >= 2005 && r.year <= 2014);
    if (period === "recent") return completeRows.filter(r => r.year >= 2015);
    return completeRows;
  }, [completeRows, period]);

  const model = useMemo(() => fitModel(rows), [rows]);

  const annual = useMemo(() => {
    if (!model) return [];
    const groups = new Map();
    rows.forEach((r, i) => {
      if (!groups.has(r.year)) groups.set(r.year, { actual: [], predicted: [] });
      groups.get(r.year).actual.push(r.growth);
      groups.get(r.year).predicted.push(model.predicted[i]);
    });
    return [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([year, v]) => ({
      year: String(year),
      actual: v.actual.reduce((a, b) => a + b, 0) / v.actual.length,
      predicted: v.predicted.reduce((a, b) => a + b, 0) / v.predicted.length,
    }));
  }, [rows, model]);

  const countryBars = useMemo(() => {
    const groups = new Map();
    rows.forEach(r => {
      if (!groups.has(r.country)) groups.set(r.country, []);
      groups.get(r.country).push(r.growth);
    });
    return [...groups.entries()]
      .filter(([, values]) => values.length >= 5)
      .map(([country, values]) => ({
        country,
        growth: values.reduce((a, b) => a + b, 0) / values.length,
        count: values.length,
      }))
      .sort((a, b) => b.growth - a.growth)
      .slice(0, 10)
      .reverse();
  }, [rows]);

  if (loading) return <div className="panel loading-state">Building the GDP impact model from validated observations…</div>;

  if (error) return (
    <div className="panel gdp-panel">
      <div className="gdp-empty"><Activity size={25}/><h3>Model data unavailable</h3><p>{error}</p><button className="primary-button" onClick={loadData}>Retry</button></div>
    </div>
  );

  if (!model) return (
    <div className="panel gdp-panel">
      <div className="gdp-empty"><Activity size={25}/><h3>Insufficient complete observations</h3><p>The selected period does not contain enough usable records to estimate the model.</p></div>
    </div>
  );

  const coefficientPlot = {
    ...layout,
    margin: { l: 145, r: 35, t: 15, b: 45 },
    xaxis: { ...layout.xaxis, title: { text: "Standardized coefficient", font: { size: 10 } } },
    yaxis: { ...layout.yaxis, automargin: true },
  };

  const annualPlot = {
    ...layout,
    margin: { l: 55, r: 20, t: 15, b: 42 },
    barmode: "group",
    showlegend: true,
    legend: { orientation: "h", y: 1.15, x: 0 },
    xaxis: { ...layout.xaxis, title: "Year" },
    yaxis: { ...layout.yaxis, title: "GDP growth (%)" },
  };

  const countryPlot = {
    ...layout,
    margin: { l: 115, r: 25, t: 12, b: 42 },
    xaxis: { ...layout.xaxis, title: "Average GDP growth (%)" },
    yaxis: { ...layout.yaxis, automargin: true },
  };

  return (
    <div className="gdp-page">
      <section className="gdp-hero">
        <div>
          <div className="gdp-overline">QUANTITATIVE RESEARCH / PANEL DATA</div>
          <h2>What moves economic growth?</h2>
          <p>Measuring the relationship between innovation, research investment, trade and national GDP growth.</p>
        </div>
        <div className="gdp-hero-side">
          <span className="gdp-period-label">ANALYSIS WINDOW</span>
          <select className="control" value={period} onChange={e => setPeriod(e.target.value)}>
            <option value="all">1990–2024 · Full period</option>
            <option value="early">1990–2004 · Early period</option>
            <option value="middle">2005–2014 · Middle period</option>
            <option value="recent">2015–2024 · Recent period</option>
          </select>
          <button className="primary-button" onClick={loadData}><RefreshCw size={13}/> Refresh model</button>
        </div>
      </section>

      <div className="gdp-kpis">
        <div className="gdp-stat"><span>COMPLETE RECORDS</span><strong>{model.n.toLocaleString("en-US")}</strong><small>Country-year observations</small></div>
        <div className="gdp-stat"><span>COUNTRIES</span><strong>{model.countries}</strong><small>With complete indicator coverage</small></div>
        <div className="gdp-stat"><span>MODEL R²</span><strong>{fmt(model.r2)}</strong><small>In-sample explanatory fit</small></div>
        <div className="gdp-stat"><span>MODEL RMSE</span><strong>{fmt(model.rmse)}<i> pp</i></strong><small>GDP growth percentage points</small></div>
      </div>

      <section className="gdp-panel">
        <div className="gdp-section-head">
          <div><span className="gdp-overline">01 / MODEL INTERPRETATION</span><h3>Growth drivers</h3><p>Standardized coefficients · 95% confidence intervals</p></div>
          <span className="gdp-tag">MULTIVARIABLE OLS</span>
        </div>
        <div className="gdp-chart gdp-coeff-chart">
          <Plot data={[{
            type: "bar", orientation: "h",
            y: model.drivers.map(d => d.label).reverse(),
            x: model.drivers.map(d => d.beta).reverse(),
            marker: { color: model.drivers.map((d, i) => d.beta >= 0 ? COLORS[i] : "#ff7585").reverse(), line: { width: 0 } },
            error_x: {
              type: "data",
              array: model.drivers.map(d => Math.max(0, d.high - d.beta)).reverse(),
              arrayminus: model.drivers.map(d => Math.max(0, d.beta - d.low)).reverse(),
              color: "#dce5f1", thickness: 1.3, width: 4,
            },
            hovertemplate: "%{y}<br>Coefficient: %{x:.3f}<extra></extra>",
          }]} layout={coefficientPlot} config={config} useResizeHandler style={{ width: "100%", height: "100%" }}/>
        </div>
        <div className="gdp-driver-list">
          {model.drivers.map((d, i) => (
            <div className="gdp-driver-row" key={d.label}>
              <span className="gdp-driver-dot" style={{ background: d.beta >= 0 ? COLORS[i] : "#ff7585" }}/>
              <strong>{d.label}</strong>
              <span className={d.beta >= 0 ? "gdp-positive" : "gdp-negative"}>{d.beta >= 0 ? "+" : ""}{d.beta.toFixed(3)}</span>
              <small>95% CI [{d.low.toFixed(3)}, {d.high.toFixed(3)}]</small>
            </div>
          ))}
        </div>
      </section>

      <div className="gdp-chart-grid">
        <section className="gdp-panel">
          <div className="gdp-section-head">
            <div><span className="gdp-overline">02 / MODEL PERFORMANCE</span><h3>Observed vs estimated growth</h3><p>Annual country averages · grouped comparison</p></div>
          </div>
          <div className="gdp-chart">
            <Plot data={[
              { type: "bar", name: "Observed", x: annual.map(d => d.year), y: annual.map(d => d.actual), marker: { color: "#38d9e8" }, hovertemplate: "%{x}<br>Observed: %{y:.2f}%<extra></extra>" },
              { type: "bar", name: "Model estimate", x: annual.map(d => d.year), y: annual.map(d => d.predicted), marker: { color: "#e5bd69" }, hovertemplate: "%{x}<br>Estimated: %{y:.2f}%<extra></extra>" },
            ]} layout={annualPlot} config={config} useResizeHandler style={{ width: "100%", height: "100%" }}/>
          </div>
        </section>

        <section className="gdp-panel">
          <div className="gdp-section-head">
            <div><span className="gdp-overline">03 / COUNTRY LANDSCAPE</span><h3>Highest average growth</h3><p>Top 10 in selected period · minimum 5 records</p></div>
          </div>
          <div className="gdp-chart">
            <Plot data={[{
              type: "bar", orientation: "h",
              y: countryBars.map(d => d.country),
              x: countryBars.map(d => d.growth),
              marker: { color: "#638bff" },
              customdata: countryBars.map(d => d.count),
              hovertemplate: "%{y}<br>Average growth: %{x:.2f}%<br>Records: %{customdata}<extra></extra>",
            }]} layout={countryPlot} config={config} useResizeHandler style={{ width: "100%", height: "100%" }}/>
          </div>
        </section>
      </div>

      <section className="gdp-panel gdp-method">
        <div className="gdp-section-head">
          <div><span className="gdp-overline">04 / RESEARCH DESIGN</span><h3>How to read this analysis</h3><p>Transparent model specification and limitations</p></div>
          <Info size={18} color="#e5bd69"/>
        </div>
        <div className="gdp-method-grid">
          <div><strong>Outcome</strong><p>Real GDP growth (%)</p></div>
          <div><strong>Predictors</strong><p>R&D expenditure, patent intensity, scientific publications, trade openness and log population.</p></div>
          <div><strong>Estimation</strong><p>Ordinary least squares on standardized predictors, using complete valid country-year records.</p></div>
          <div><strong>Interpretation</strong><p>Coefficients describe conditional associations in this pooled sample. They do not establish causality.</p></div>
        </div>
        <div className="gdp-caveat">
          <strong>Important:</strong> This is a pooled observational model. Country-specific differences, time effects, serial correlation and endogeneity may affect estimates. Confidence intervals shown are conventional OLS intervals, not country-clustered robust intervals. R² is an in-sample fit measure, not proof of predictive performance.
        </div>
        <div className="gdp-footnote">
          <span>DATA SOURCE · CHRONOS VALIDATED OBSERVATIONS</span>
          <span>{loadedAt ? `UPDATED ${loadedAt.toLocaleTimeString()}` : "LIVE API DATA"}</span>
        </div>
      </section>
    </div>
  );
}

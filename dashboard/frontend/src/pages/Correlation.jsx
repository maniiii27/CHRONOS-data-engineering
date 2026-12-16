import { useEffect, useMemo, useState } from "react";
import Plot from "react-plotly.js";
import { GitBranch, RefreshCw, Activity, TrendingUp } from "lucide-react";
import { getTimeseries } from "../services/api";

const IDS = [
  "gdp_current_usd",
  "gdp_per_capita_usd",
  "merchandise_exports_usd",
  "merchandise_imports_usd",
  "patent_applications_per_million",
  "research_spending_gdp_pct",
  "scientific_publications_per_million",
  "population",
  "gdp_growth_pct",
];

const PAIRS = [
  { id: "gdp_exports", label: "GDP vs Merchandise Exports", short: "GDP / Exports", x: "gdp", y: "exports", xLabel: "GDP (current USD)", yLabel: "Merchandise exports (USD)" },
  { id: "income_patents", label: "GDP per Capita vs Patents", short: "Income / Patents", x: "gdpPc", y: "patents", xLabel: "GDP per capita (current USD)", yLabel: "Patents per million" },
  { id: "rd_patents", label: "R&D Spending vs Patents", short: "R&D / Patents", x: "rd", y: "patents", xLabel: "R&D spending (% GDP)", yLabel: "Patents per million" },
  { id: "rd_publications", label: "R&D Spending vs Publications", short: "R&D / Publications", x: "rd", y: "publications", xLabel: "R&D spending (% GDP)", yLabel: "Scientific publications per million" },
  { id: "patents_exports_pc", label: "Patents vs Exports per Capita", short: "Patents / Exports", x: "patents", y: "exportsPc", xLabel: "Patents per million", yLabel: "Merchandise exports per capita (USD)" },
  { id: "openness_growth", label: "Trade Openness vs GDP Growth", short: "Openness / Growth", x: "openness", y: "growth", xLabel: "Merchandise trade openness (% GDP)", yLabel: "Real GDP growth (%)" },
];

const COLORS = ["#38d9e8", "#e5bd69", "#638bff", "#53d6a0", "#ff7585", "#b99aff"];

const valid = r =>
  String(r.quality_status).toUpperCase() === "VALID" &&
  r.value !== null &&
  r.value !== "" &&
  Number.isFinite(Number(r.value));

function averageRanks(values) {
  const sorted = values.map((value, index) => ({ value, index }))
    .sort((a, b) => a.value - b.value);
  const ranks = Array(values.length);
  let i = 0;

  while (i < sorted.length) {
    let j = i + 1;
    while (j < sorted.length && sorted[j].value === sorted[i].value) j++;
    const rank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) ranks[sorted[k].index] = rank;
    i = j;
  }
  return ranks;
}

function pearson(x, y) {
  const n = x.length;
  if (n < 3) return null;

  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let numerator = 0, dx = 0, dy = 0;

  for (let i = 0; i < n; i++) {
    const a = x[i] - mx;
    const b = y[i] - my;
    numerator += a * b;
    dx += a * a;
    dy += b * b;
  }

  return dx && dy ? numerator / Math.sqrt(dx * dy) : null;
}


function logGamma(z) {
  const p = [
    676.5203681218851, -1259.1392167224028, 771.3234287776531,
    -176.6150291621406, 12.507343278686905, -0.13857109526572012,
    9.984369578019572e-6, 1.5056327351493116e-7
  ];
  if (z < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
  z -= 1;
  let x = 0.9999999999998099;
  p.forEach((v, i) => { x += v / (z + i + 1); });
  const t = z + p.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

function betaFraction(a, b, x) {
  const tiny = 1e-300;
  let c = 1;
  let d = 1 - (a + b) * x / (a + 1);
  if (Math.abs(d) < tiny) d = tiny;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= 200; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((a - 1 + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d; h *= d * c;

    aa = -(a + m) * (a + b + m) * x / ((a + m2) * (a + 1 + m2));
    d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < 3e-14) break;
  }
  return h;
}

function regularizedBeta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const factor = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) +
    a * Math.log(x) + b * Math.log1p(-x)
  );
  return x < (a + 1) / (a + b + 2)
    ? factor * betaFraction(a, b, x) / a
    : 1 - factor * betaFraction(b, a, 1 - x) / b;
}

function pearsonPValue(r, n) {
  if (r == null || n < 3) return null;
  if (Math.abs(r) >= 1) return 0;
  const df = n - 2;
  const t2 = r * r * df / (1 - r * r);
  return regularizedBeta(df / (df + t2), df / 2, 0.5);
}

function pearsonConfidenceInterval(r, n) {
  if (r == null || n <= 3) return null;
  const bounded = Math.max(-0.999999, Math.min(0.999999, r));
  const z = 0.5 * Math.log((1 + bounded) / (1 - bounded));
  const margin = 1.96 / Math.sqrt(n - 3);
  const inverse = v => (Math.exp(2 * v) - 1) / (Math.exp(2 * v) + 1);
  return [inverse(z - margin), inverse(z + margin)];
}

function calculateStats(rows) {
  const x = rows.map(r => r.x);
  const y = rows.map(r => r.y);
  return {
    n: rows.length,
    pearson: pearson(x, y),
    spearman: pearson(averageRanks(x), averageRanks(y)),
    pValue: pearsonPValue(pearson(x, y), rows.length),
    confidenceInterval: pearsonConfidenceInterval(pearson(x, y), rows.length),
  };
}

function correlationLabel(value) {
  if (value == null) return "Not calculable";
  const a = Math.abs(value);
  const strength = a >= .7 ? "Strong" : a >= .4 ? "Moderate" : a >= .2 ? "Weak" : "Very weak";
  return `${strength} ${value >= 0 ? "positive" : "negative"} association`;
}

const layoutBase = {
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#a9b8cc", family: "DM Sans, sans-serif", size: 11 },
  margin: { l: 70, r: 25, t: 25, b: 65 },
  xaxis: { gridcolor: "rgba(148,170,200,.12)", zerolinecolor: "rgba(148,170,200,.2)" },
  yaxis: { gridcolor: "rgba(148,170,200,.12)", zerolinecolor: "rgba(148,170,200,.2)" },
};

const panelStyle = {
  padding: 20,
  background: "linear-gradient(145deg, rgba(17,31,49,.96), rgba(10,20,34,.96))",
  border: "1px solid rgba(148,170,200,.13)",
  borderRadius: 13,
};

const formatCoefficient = value =>
  value == null ? "—" : `${value > 0 ? "+" : ""}${value.toFixed(3)}`;

export default function Correlation() {
  const [data, setData] = useState({});
  const [selectedPair, setSelectedPair] = useState(PAIRS[0].id);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadedAt, setLoadedAt] = useState(null);
  const [selectedCountry, setSelectedCountry] = useState("ALL");
  const [startYear, setStartYear] = useState(1990);
  const [endYear, setEndYear] = useState(2024);

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const next = {};

      // Limit concurrency to three requests to reduce API timeouts.
      for (let i = 0; i < IDS.length; i += 3) {
        const batch = IDS.slice(i, i + 3);
        const results = await Promise.all(
          batch.map(id =>
            getTimeseries(id, { startYear: 1990, endYear: 2024 })
          )
        );

        batch.forEach((id, index) => {
          const records = Array.isArray(results[index].data)
            ? results[index].data
            : [];
          next[id] = records.filter(valid);
        });
      }

      setData(next);
      setLoadedAt(new Date());
    } catch (e) {
      console.error("Correlation data loading failed:", e);
      setError(
        e.response?.data?.detail ||
        e.message ||
        "Unable to load correlation data. Please retry."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const analyses = useMemo(() => {
    const maps = {};

    IDS.forEach(id => {
      maps[id] = new Map(
        (data[id] || []).map(r => [`${r.entity_id}|${r.year}`, r])
      );
    });

    const get = (id, key) => maps[id]?.get(key);

    const buildRows = pair => {
      const sourceIds = {
        gdp: ["gdp_current_usd"],
        gdpPc: ["gdp_per_capita_usd"],
        exports: ["merchandise_exports_usd"],
        imports: ["merchandise_imports_usd"],
        patents: ["patent_applications_per_million"],
        rd: ["research_spending_gdp_pct"],
        publications: ["scientific_publications_per_million"],
        population: ["population"],
        exportsPc: ["merchandise_exports_usd", "population"],
        openness: [
          "merchandise_exports_usd",
          "merchandise_imports_usd",
          "gdp_current_usd",
        ],
        growth: ["gdp_growth_pct"],
      };

      const required = [
        ...new Set([
          ...sourceIds[pair.x],
          ...sourceIds[pair.y],
        ]),
      ];

      const base = maps[required[0]];
      const rows = [];

      for (const [key, first] of base || []) {
        const rowYear = Number(first.year);
        if (selectedCountry !== "ALL" && first.iso_alpha3 !== selectedCountry) continue;
        if (rowYear < startYear || rowYear > endYear) continue;
        const records = {};
        let complete = true;

        for (const id of required) {
          records[id] = get(id, key);
          if (!records[id]) {
            complete = false;
            break;
          }
        }

        if (!complete) continue;

        const v = id => Number(records[id].value);
        let x, y;

        if (pair.id === "gdp_exports") {
          x = v("gdp_current_usd");
          y = v("merchandise_exports_usd");
        } else if (pair.id === "income_patents") {
          x = v("gdp_per_capita_usd");
          y = v("patent_applications_per_million");
        } else if (pair.id === "rd_patents") {
          x = v("research_spending_gdp_pct");
          y = v("patent_applications_per_million");
        } else if (pair.id === "rd_publications") {
          x = v("research_spending_gdp_pct");
          y = v("scientific_publications_per_million");
        } else if (pair.id === "patents_exports_pc") {
          x = v("patent_applications_per_million");
          y = v("merchandise_exports_usd") / v("population");
        } else {
          x = (
            v("merchandise_exports_usd") +
            v("merchandise_imports_usd")
          ) / v("gdp_current_usd") * 100;
          y = v("gdp_growth_pct");
        }

        if (Number.isFinite(x) && Number.isFinite(y)) {
          rows.push({
            x,
            y,
            country: first.country_name,
            iso: first.iso_alpha3,
            entityId: first.entity_id,
            year: Number(first.year),
          });
        }
      }

      return rows;
    };

    return PAIRS.map(pair => {
      const rows = buildRows(pair);
      return { ...pair, rows, ...calculateStats(rows) };
    });
  }, [data, selectedCountry, startYear, endYear]);

  const availableCountries = useMemo(() => {
    const unique = new Map();
    (data.gdp_current_usd || []).forEach(row => {
      if (row.iso_alpha3 && row.country_name) {
        unique.set(row.iso_alpha3, row.country_name);
      }
    });
    return [...unique.entries()]
      .map(([iso, name]) => ({ iso, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [data]);

  const current = analyses.find(a => a.id === selectedPair) || analyses[0];

  const scatter = useMemo(() => {
    if (!current?.rows.length) return [];

    const rows = current.rows;
    const x = rows.map(r => r.x);
    const y = rows.map(r => r.y);
    const stats = calculateStats(rows);

    const mx = x.reduce((a, b) => a + b, 0) / x.length;
    const my = y.reduce((a, b) => a + b, 0) / y.length;
    const denominator = x.reduce((sum, v) => sum + (v - mx) ** 2, 0);

    const slope = denominator
      ? x.reduce((sum, v, i) => sum + (v - mx) * (y[i] - my), 0) / denominator
      : null;

    const intercept = slope == null ? null : my - slope * mx;
    const minX = Math.min(...x);
    const maxX = Math.max(...x);

    return [
      {
        x,
        y,
        text: rows.map(r => `${r.country} · ${r.year}`),
        type: "scatter",
        mode: "markers",
        name: "Country-year observations",
        marker: {
          size: 4,
          color: rows.map(r => r.year),
          colorscale: [
            [0, "#526b9a"],
            [.5, "#38b8cf"],
            [1, "#e5bd69"],
          ],
          cmin: 1990,
          cmax: 2024,
          opacity: .42,
          line: { width: 0 },
          showscale: true,
          colorbar: {
            title: { text: "Year", font: { color: "#a9b8cc", size: 10 } },
            tickfont: { color: "#8295ad", size: 9 },
            thickness: 9,
            len: .7,
            outlinewidth: 0,
          },
        },
        hovertemplate:
          "%{text}<br>X: %{x:,.4g}<br>Y: %{y:,.4g}<extra></extra>",
      },
      ...(stats.pearson !== null && slope !== null ? [{
        x: [minX, maxX],
        y: [slope * minX + intercept, slope * maxX + intercept],
        type: "scatter",
        mode: "lines",
        name: "Linear trend",
        line: { color: "#e5bd69", width: 2, dash: "dash" },
        hoverinfo: "skip",
      }] : []),
    ];
  }, [current]);

  const heatmap = useMemo(() => [{
    type: "heatmap",
    x: ["Pearson r", "Spearman ρ"],
    y: analyses.map(a => a.short),
    z: analyses.map(a => [a.pearson, a.spearman]),
    text: analyses.map(a => [
      a.pearson == null ? "N/A" : a.pearson.toFixed(3),
      a.spearman == null ? "N/A" : a.spearman.toFixed(3),
    ]),
    texttemplate: "%{text}",
    textfont: { color: "#f2f7ff", size: 12 },
    customdata: analyses.map(a => [a.n, a.n]),
    zmin: -1,
    zmax: 1,
    colorscale: [
      [0, "#e56b79"],
      [.5, "#17263a"],
      [1, "#38d9e8"],
    ],
    showscale: true,
    colorbar: {
      title: { text: "Coefficient", font: { color: "#a9b8cc" } },
      tickfont: { color: "#a9b8cc" },
      thickness: 10,
      len: .85,
    },
    xgap: 5,
    ygap: 5,
    hoverongaps: false,
    hovertemplate:
      "%{y}<br>%{x}: %{z:.3f}<br>N = %{customdata}<extra></extra>",
  }], [analyses]);

  const totalPairs = analyses.reduce((sum, a) => sum + a.n, 0);
  const currentIndex = analyses.findIndex(a => a.id === selectedPair);

  return (
    <div style={{ display: "grid", gap: 18 }}>

      <section className="panel" style={panelStyle}>
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 15,
          flexWrap: "wrap",
        }}>
          <div>
            <div className="eyebrow">CHRONOS / ANALYTICS ENGINE</div>
            <h2 style={{
              color: "#edf5ff",
              fontSize: 23,
              margin: "9px 0 6px",
              fontWeight: 650,
            }}>
              Correlation Analysis
            </h2>
            <div className="chart-subtitle">
              Measuring relationships across economic, trade and innovation indicators
            </div>
          </div>

          <button
            className="primary-button"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw size={13} />
            {loading ? "Loading observations…" : "Refresh data"}
          </button>
        </div>

        <div style={{
          display: "flex",
          gap: 18,
          flexWrap: "wrap",
          marginTop: 19,
          paddingTop: 14,
          borderTop: "1px solid rgba(148,170,200,.13)",
          color: "#8fa3bd",
          fontSize: 11,
        }}>
          <span><Activity size={12} style={{ verticalAlign: "middle" }} /> 1990–2024</span>
          <span>6 analytical relationships</span>
          <span>2 statistical methods</span>
          <span>Exact country-year matching</span>
          {loadedAt && <span>Updated {loadedAt.toLocaleTimeString()}</span>}
        </div>
      </section>

      <section className="panel" style={{ ...panelStyle, display: "flex", flexWrap: "wrap", alignItems: "end", gap: 14 }}>
        <label style={{ display: "grid", gap: 6, flex: "1 1 220px" }}>
          <span className="chart-subtitle">COUNTRY</span>
          <select value={selectedCountry} onChange={e => setSelectedCountry(e.target.value)}
            style={{ background: "#111e2c", color: "#dce8f3", border: "1px solid #30445a", borderRadius: 6, padding: "10px 12px" }}>
            <option value="ALL">All countries</option>
            {availableCountries.map(c => <option key={c.iso} value={c.iso}>{c.name}</option>)}
          </select>
        </label>
        <label style={{ display: "grid", gap: 6, flex: "1 1 130px" }}>
          <span className="chart-subtitle">START YEAR</span>
          <select value={startYear} onChange={e => setStartYear(Math.min(Number(e.target.value), endYear))}
            style={{ background: "#111e2c", color: "#dce8f3", border: "1px solid #30445a", borderRadius: 6, padding: "10px 12px" }}>
            {Array.from({ length: 35 }, (_, i) => 1990 + i).map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <label style={{ display: "grid", gap: 6, flex: "1 1 130px" }}>
          <span className="chart-subtitle">END YEAR</span>
          <select value={endYear} onChange={e => setEndYear(Math.max(Number(e.target.value), startYear))}
            style={{ background: "#111e2c", color: "#dce8f3", border: "1px solid #30445a", borderRadius: 6, padding: "10px 12px" }}>
            {Array.from({ length: 35 }, (_, i) => 1990 + i).map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <button className="primary-button" onClick={() => { setSelectedCountry("ALL"); setStartYear(1990); setEndYear(2024); }}>
          Reset filters
        </button>
        <div className="chart-subtitle" style={{ flexBasis: "100%" }}>
          Filters apply to matched country-year observations without reloading the database.
        </div>
      </section>

      {error && (
        <section className="panel error-state">
          <strong>Data retrieval failed</strong>
          <div>{error}</div>
          <button className="primary-button" onClick={loadData} style={{ marginTop: 12 }}>
            Retry loading
          </button>
        </section>
      )}

      {loading && (
        <section className="panel loading-state">
          Retrieving observations in smaller batches and calculating correlations…
        </section>
      )}

      {!loading && !error && (
        <>
          <div className="kpi-grid">
            <div className="panel kpi">
              <div className="kpi-label">RELATIONSHIPS ANALYSED</div>
              <div className="kpi-value accent-cyan">06</div>
              <div className="kpi-foot">Economic · Trade · Innovation</div>
              <GitBranch size={19} style={iconStyle} />
            </div>

            <div className="panel kpi">
              <div className="kpi-label">PAIRWISE OBSERVATIONS</div>
              <div className="kpi-value accent-gold">
                {totalPairs.toLocaleString("en-US")}
              </div>
              <div className="kpi-foot">Sum of six pair-specific samples</div>
              <Activity size={19} style={iconStyle} />
            </div>

            <div className="panel kpi">
              <div className="kpi-label">CORRELATION METHODS</div>
              <div className="kpi-value accent-blue">02</div>
              <div className="kpi-foot">Pearson · Spearman</div>
              <TrendingUp size={19} style={iconStyle} />
            </div>
          </div>

          <section className="panel chart-panel" style={panelStyle}>
            <div className="chart-header">
              <div>
                <div className="chart-title">Global correlation matrix</div>
                <div className="chart-subtitle">
                  Six relationships · coefficients range from −1 to +1
                </div>
              </div>
              <GitBranch size={18} color="#38d9e8" />
            </div>

            <Plot
              data={heatmap}
              layout={{
                ...layoutBase,
                autosize: true,
                height: 390,
                margin: { l: 155, r: 75, t: 25, b: 55 },
                xaxis: { ...layoutBase.xaxis, side: "top" },
                yaxis: {
                  ...layoutBase.yaxis,
                  automargin: true,
                  autorange: "reversed",
                },
              }}
              config={{ responsive: true, displaylogo: false }}
              useResizeHandler
              style={{ width: "100%", height: 390 }}
            />

            <div style={{ color: "#8295ad", fontSize: 10, padding: "0 8px" }}>
              Missing or non-calculable coefficients remain blank, not zero.
              Select a relationship below to inspect its observations.
            </div>
          </section>

          <section className="panel chart-panel" style={panelStyle}>
            <div className="chart-header">
              <div>
                <div className="chart-title">Relationship explorer</div>
                <div className="chart-subtitle">
                  Select one of the six analytical relationships
                </div>
              </div>
            </div>

            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))",
              gap: 8,
              margin: "15px 0 20px",
            }}>
              {analyses.map((a, index) => (
                <button
                  key={a.id}
                  onClick={() => setSelectedPair(a.id)}
                  style={{
                    textAlign: "left",
                    padding: "12px 13px",
                    borderRadius: 9,
                    border: selectedPair === a.id
                      ? "1px solid rgba(56,217,232,.65)"
                      : "1px solid rgba(148,170,200,.16)",
                    background: selectedPair === a.id
                      ? "rgba(56,217,232,.09)"
                      : "rgba(9,19,32,.65)",
                    color: selectedPair === a.id ? "#e9fbff" : "#a9b8cc",
                    cursor: "pointer",
                    font: "inherit",
                  }}
                >
                  <div style={{ fontSize: 10, color: COLORS[index], marginBottom: 7 }}>
                    ANALYSIS 0{index + 1}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>
                    {a.short}
                  </div>
                  <div style={{ fontSize: 10, color: "#8498b2", marginTop: 6 }}>
                    N = {a.n.toLocaleString("en-US")}
                  </div>
                </button>
              ))}
            </div>

            <div style={{
              fontSize: 16,
              color: "#edf5ff",
              fontWeight: 600,
              marginBottom: 14,
            }}>
              {current.label}
            </div>

            <div className="kpi-grid">
              <div className="panel kpi">
                <div className="kpi-label">PEARSON r</div>
                <div className="kpi-value accent-cyan">
                  {formatCoefficient(current.pearson)}
                </div>
                <div className="kpi-foot">
                  {correlationLabel(current.pearson)}
                </div>
              </div>

              <div className="panel kpi">
                <div className="kpi-label">SPEARMAN ρ</div>
                <div className="kpi-value accent-gold">
                  {formatCoefficient(current.spearman)}
                </div>
                <div className="kpi-foot">
                  {correlationLabel(current.spearman)}
                </div>
              </div>

              <div className="panel kpi">
                <div className="kpi-label">SAMPLE SIZE · N</div>
                <div className="kpi-value accent-blue">
                  {current.n.toLocaleString("en-US")}
                </div>
                <div className="kpi-foot">Complete country-year pairs</div>
              </div>
            </div>

            {current.n >= 3 ? (
              <Plot
                data={scatter}
                layout={{
                  ...layoutBase,
                  autosize: true,
                  height: 480,
                  margin: { l: 80, r: 25, t: 35, b: 85 },
                  xaxis: {
                    ...layoutBase.xaxis,
                    title: { text: current.xLabel, standoff: 15 },
                    automargin: true,
                  },
                  yaxis: {
                    ...layoutBase.yaxis,
                    title: { text: current.yLabel, standoff: 15 },
                    automargin: true,
                  },
                  legend: { orientation: "h", y: -0.28 },
                  hovermode: "closest",
                }}
                config={{ responsive: true, displaylogo: false }}
                useResizeHandler
                style={{ width: "100%", height: 480 }}
              />
            ) : (
              <div className="chart-placeholder">
                Insufficient matched observations to calculate this relationship.
              </div>
            )}

            <div style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
              fontSize: 10,
              color: "#8295ad",
            }}>
              <span>Each point represents one country in one year.</span>
              <span>Dashed line represents the least-squares linear trend.</span>
            </div>
          </section>

          <section className="panel chart-panel" style={panelStyle}>
            <div className="chart-header">
              <div>
                <div className="chart-title">Statistical results</div>
                <div className="chart-subtitle">
                  Comparative results for all six relationships
                </div>
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>RELATIONSHIP</th>
                    <th>PEARSON r</th>
                    <th>INTERPRETATION</th>
                    <th>P-VALUE</th>
                    <th>95% CI</th>
                    <th>SPEARMAN ρ</th>
                    <th>INTERPRETATION</th>
                    <th>SAMPLE N</th>
                  </tr>
                </thead>
                <tbody>
                  {analyses.map(a => (
                    <tr
                      key={a.id}
                      onClick={() => setSelectedPair(a.id)}
                      style={{
                        cursor: "pointer",
                        background: selectedPair === a.id
                          ? "rgba(56,217,232,.055)"
                          : "transparent",
                      }}
                    >
                      <td>{a.label}</td>
                      <td className="mono">{formatCoefficient(a.pearson)}</td>
                      <td>{correlationLabel(a.pearson)}</td>
                      <td className="mono">{a.pValue == null ? "—" : a.pValue < 0.001 ? "<0.001" : a.pValue.toFixed(3)}</td>
                      <td className="mono">{a.confidenceInterval ? `[${a.confidenceInterval[0].toFixed(2)}, ${a.confidenceInterval[1].toFixed(2)}]` : "—"}</td>
                      <td className="mono">{formatCoefficient(a.spearman)}</td>
                      <td>{correlationLabel(a.spearman)}</td>
                      <td className="mono">{a.n.toLocaleString("en-US")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="race-disclaimer">
            Methodology: VALID observations only, matched using entity_id and
            exact year. Each relationship uses its own complete-case sample.
            No missing observations are imputed. Trade openness =
            (merchandise exports + merchandise imports) ÷ current GDP × 100.
            Exports per capita = merchandise exports ÷ population.
            Pearson measures linear association; Spearman measures rank
            association. Pearson p-values use a two-sided t-test; 95% confidence
            intervals use Fisher's z approximation. The inference assumes
            independent observations, which may not hold for repeated country-year
            records. Correlation does not establish causation.
          </div>
        </>
      )}
    </div>
  );
}

const iconStyle = {
  position: "absolute",
  right: 18,
  top: 18,
  opacity: .35,
};

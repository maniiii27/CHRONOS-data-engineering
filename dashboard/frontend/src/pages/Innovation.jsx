import { useEffect, useMemo, useState } from "react";
import Plot from "react-plotly.js";
import CountryPicker from "../components/CountryPicker";
import { Lightbulb, TrendingUp, RefreshCw, Globe2 } from "lucide-react";
import { getTimeseries } from "../services/api";

const INDICATORS = [
  {
    id: "patent_applications",
    title: "Global Patent Leadership",
    subtitle: "Annual patent applications",
    unit: "Applications",
    format: ",.0f",
  },
  {
    id: "patent_applications_per_million",
    title: "Patent Intensity",
    subtitle: "Patent applications per million people",
    unit: "Applications per million",
    format: ",.2f",
  },
  {
    id: "research_spending_gdp_pct",
    title: "Research & Development Investment",
    subtitle: "Research spending as a percentage of GDP",
    unit: "GDP percentage",
    format: ".2f",
  },
  {
    id: "scientific_publications_per_million",
    title: "Scientific Publication Output",
    subtitle: "Scientific publications per million people",
    unit: "Articles per million",
    format: ",.2f",
  },
];

const COLORS = [
  "#38d9e8", "#e5bd69", "#638bff", "#53d6a0", "#ff7585",
  "#b99aff", "#f59e67", "#7dd3fc", "#f0abfc", "#a3e635",
];

const valid = row =>
  String(row.quality_status).toUpperCase() === "VALID" &&
  row.value !== null &&
  Number.isFinite(Number(row.value));

const BASE_LAYOUT = {
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#a9b8cc", family: "DM Sans, sans-serif", size: 11 },
  margin: { l: 70, r: 25, t: 20, b: 55 },
  xaxis: { gridcolor: "rgba(148,170,200,.12)" },
  yaxis: { gridcolor: "rgba(148,170,200,.12)" },
  legend: { orientation: "h", y: -0.22 },
  hovermode: "x unified",
};

const CONTROL = {
  background: "#0b1422",
  border: "1px solid rgba(148,170,200,.22)",
  borderRadius: 7,
  color: "#e8edf5",
  padding: "9px 11px",
  font: "12px 'DM Sans', sans-serif",
};

function ChartPanel({ item, children }) {
  return (
    <section className="panel chart-panel" style={{ minWidth: 0 }}>
      <div className="chart-header">
        <div>
          <div className="chart-title">{item.title}</div>
          <div className="chart-subtitle">{item.subtitle}</div>
        </div>
        <Lightbulb size={18} color="#38d9e8" />
      </div>
      {children}
    </section>
  );
}

export default function Innovation() {
  const [datasets, setDatasets] = useState({});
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
      const results = await Promise.all(
        INDICATORS.map(item =>
          getTimeseries(item.id, {
            startYear: 1990,
            endYear: 2024,
          })
        )
      );

      const next = {};

      INDICATORS.forEach((item, index) => {
        next[item.id] = Array.isArray(results[index].data)
          ? results[index].data.filter(valid)
          : [];
      });

      const latestPatentYear = Math.max(
        ...next.patent_applications.map(row => Number(row.year))
      );
      const patent2024 = next.patent_applications.filter(
        row => Number(row.year) === latestPatentYear
      );

      const topCountries = [...patent2024]
        .sort((a, b) => Number(b.value) - Number(a.value))
        .slice(0, 10);

      const countryOptions = [
        ...new Map(
          Object.values(next).flat().map(row => [
            row.iso_alpha3,
            {
              code: row.iso_alpha3,
              name: row.country_name,
            },
          ])
        ).values(),
      ].sort((a, b) => a.name.localeCompare(b.name));

      setDatasets(next);
      setCountries(countryOptions);
      setSelected(topCountries.map(row => row.iso_alpha3).filter(Boolean));
    } catch (e) {
      console.error(e);
      setError(
        e.response?.data?.detail ||
        e.message ||
        "Could not load innovation data."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const selectedSet = useMemo(
    () => new Set(selected),
    [selected]
  );

  function chartTraces(indicatorId) {
    const rows = (datasets[indicatorId] || []).filter(row =>
      selectedSet.has(row.iso_alpha3) &&
      Number(row.year) >= start &&
      Number(row.year) <= end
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
        line: {
          width: 2.5,
          color: COLORS[index % COLORS.length],
        },
        hovertemplate:
          "%{x}: %{y:,.3f}<extra>%{fullData.name}</extra>",
      };
    }).filter(trace => trace.x.length);
  }

  const totalObservations = Object.values(datasets).reduce(
    (sum, rows) => sum + rows.length,
    0
  );

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <section className="panel" style={{ padding: 20 }}>
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 15,
          flexWrap: "wrap",
        }}>
          <div>
            <div className="eyebrow">TECHNOLOGICAL LEADERSHIP ENGINE</div>
            <div className="chart-title" style={{ fontSize: 17, marginTop: 7 }}>
              Measuring the global innovation landscape
            </div>
            <div className="chart-subtitle">
              Patents · Research investment · Scientific output
            </div>
          </div>

          <button
            className="primary-button"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw size={13} />
            {loading ? "Loading…" : "Refresh data"}
          </button>
        </div>

        <div style={{
          display: "flex",
          gap: 20,
          flexWrap: "wrap",
          marginTop: 22,
        }}>
          <label style={{
            display: "grid",
            gap: 7,
            fontSize: 11,
            color: "#9aabc0",
          }}>
            START YEAR
            <input
              type="number"
              min="1990"
              max={end}
              value={start}
              onChange={e =>
                setStart(Math.min(Number(e.target.value), end))
              }
              style={CONTROL}
            />
          </label>

          <label style={{
            display: "grid",
            gap: 7,
            fontSize: 11,
            color: "#9aabc0",
          }}>
            END YEAR
            <input
              type="number"
              min={start}
              max="2024"
              value={end}
              onChange={e =>
                setEnd(Math.max(Number(e.target.value), start))
              }
              style={CONTROL}
            />
          </label>

          <div style={{ display: "grid", gap: 7, minWidth: 260 }}>
  <div style={{ fontSize: 11, color: "#9aabc0" }}>COUNTRY SELECTION</div>
  <CountryPicker countries={countries} selected={selected} onChange={setSelected} />
</div>
        </div>

        <div style={{
          color: "#74869d",
          fontSize: 10,
          marginTop: 10,
        }}>
          Initial selection: Top 10 countries by valid 2024 patent
          applications. Countries can be changed for comparison.
        </div>
      </section>

      {error && (
        <section className="panel error-state">{error}</section>
      )}

      {loading && (
        <section className="panel loading-state">
          Loading innovation observations from CHRONOS…
        </section>
      )}

      {!loading && !error && (
        <>
          <div className="kpi-grid">
            <div className="panel kpi">
              <div className="kpi-label">VALID OBSERVATIONS</div>
              <div className="kpi-value accent-cyan">
                {totalObservations.toLocaleString("en-US")}
              </div>
              <div className="kpi-foot">Across four innovation indicators</div>
              <Lightbulb size={19} style={iconStyle} />
            </div>

            <div className="panel kpi">
              <div className="kpi-label">COUNTRIES SELECTED</div>
              <div className="kpi-value accent-gold">
                {selected.length}
              </div>
              <div className="kpi-foot">Comparison group</div>
              <Globe2 size={19} style={iconStyle} />
            </div>

            <div className="panel kpi">
              <div className="kpi-label">YEARS IN VIEW</div>
              <div className="kpi-value accent-blue">
                {end - start + 1}
              </div>
              <div className="kpi-foot">{start}–{end}</div>
              <TrendingUp size={19} style={iconStyle} />
            </div>
          </div>

          {INDICATORS.map(item => {
            const traces = chartTraces(item.id);

            return (
              <ChartPanel key={item.id} item={item}>
                {traces.length ? (
                  <Plot
                    data={traces}
                    layout={{
                      ...BASE_LAYOUT,
                      autosize: true,
                      height: 390,
                      xaxis: {
                        ...BASE_LAYOUT.xaxis,
                        title: "Year",
                        dtick: 5,
                      },
                      yaxis: {
                        ...BASE_LAYOUT.yaxis,
                        title: item.unit,
                        tickformat: item.format,
                      },
                    }}
                    config={{
                      responsive: true,
                      displaylogo: false,
                      modeBarButtonsToRemove: ["lasso2d", "select2d"],
                    }}
                    useResizeHandler
                    style={{ width: "100%", height: 390 }}
                  />
                ) : (
                  <div className="chart-placeholder">
                    No valid observations for this country selection
                    and time period.
                  </div>
                )}
              </ChartPanel>
            );
          })}

          <div className="race-disclaimer">
            Charts use only observations marked VALID in the source
            database. Missing values are not imputed. Patent leadership
            selection uses 2024 absolute patent application counts;
            per-capita and research indicators retain their original
            source units.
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

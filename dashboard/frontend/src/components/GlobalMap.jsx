import { useEffect, useMemo, useState } from "react";
import Plot from "react-plotly.js";
import { Globe2, RefreshCw } from "lucide-react";
import { getTimeseries } from "../services/api";

const INDICATORS = [
  { id: "gdp_constant_2020_usd", label: "Real GDP", unit: "USD" },
  { id: "merchandise_exports_usd", label: "Merchandise exports", unit: "USD" },
  { id: "patent_applications", label: "Patent applications", unit: "applications" },
  { id: "research_spending_gdp_pct", label: "R&D spending", unit: "% of GDP" },
];

const YEARS = Array.from({ length: 35 }, (_, i) => 2024 - i);

const compactNumber = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";

  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(n);
};

function GlobalMap() {
  const [indicator, setIndicator] = useState(INDICATORS[0].id);
  const [year, setYear] = useState(2024);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const selectedIndicator = INDICATORS.find((item) => item.id === indicator);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError("");

    getTimeseries(indicator, {
      startYear: year,
      endYear: year,
    })
      .then(({ data }) => {
        if (active) {
          setRecords(Array.isArray(data) ? data : []);
        }
      })
      .catch((err) => {
        if (active) {
          setRecords([]);
          setError(
            err.response?.data?.detail ||
              err.message ||
              "Unable to load map data."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [indicator, year]);

  const ranked = useMemo(() => {
    const valid = records
      .filter(
        (row) =>
          row.quality_status === "VALID" &&
          row.iso_alpha3 &&
          row.value !== null &&
          row.value !== undefined &&
          Number.isFinite(Number(row.value))
      )
      .sort((a, b) => Number(b.value) - Number(a.value));

    const total = valid.length;

    return valid.map((row, index) => ({
      ...row,
      rank: index + 1,
      percentile:
        total <= 1 ? 100 : ((total - index - 1) / (total - 1)) * 100,
    }));
  }, [records]);

  const plotData = useMemo(
    () => [
      {
        type: "choropleth",
        locationmode: "ISO-3",
        locations: ranked.map((row) => row.iso_alpha3),
        z: ranked.map((row) => row.percentile),
        customdata: ranked.map((row) => [
          row.country_name,
          compactNumber(row.value),
          row.rank,
        ]),
        colorscale: [
          [0, "#142638"],
          [0.25, "#14536b"],
          [0.5, "#147f91"],
          [0.75, "#38d9e8"],
          [1, "#e5bd69"],
        ],
        zmin: 0,
        zmax: 100,
        marker: {
          line: {
            color: "#263b50",
            width: 0.45,
          },
        },
        colorbar: {
          title: {
            text: "Percentile",
            font: { color: "#a9bacb", size: 11 },
          },
          tickvals: [0, 25, 50, 75, 100],
          ticksuffix: "%",
          tickfont: { color: "#91a4b8", size: 10 },
          outlinewidth: 0,
          thickness: 10,
          len: 0.72,
          bgcolor: "rgba(0,0,0,0)",
        },
        hovertemplate:
          "<b>%{customdata[0]}</b><br>" +
          selectedIndicator.label +
          ": %{customdata[1]} " +
          selectedIndicator.unit +
          "<br>Global rank: #%{customdata[2]}" +
          "<extra></extra>",
      },
    ],
    [ranked, selectedIndicator]
  );

  const layout = {
    autosize: true,
    height: 500,
    margin: { t: 8, r: 12, b: 8, l: 12 },
    paper_bgcolor: "rgba(0,0,0,0)",
    plot_bgcolor: "rgba(0,0,0,0)",
    font: {
      family: "Inter, sans-serif",
      color: "#a9bacb",
    },
    geo: {
      scope: "world",
      projection: { type: "natural earth" },
      showframe: false,
      showcoastlines: false,
      showcountries: true,
      countrycolor: "#263b50",
      countrywidth: 0.55,
      showland: true,
      landcolor: "#101e2d",
      showocean: true,
      oceancolor: "#091522",
      showlakes: true,
      lakecolor: "#091522",
      bgcolor: "rgba(0,0,0,0)",
    },
  };

  const controlStyle = {
    background: "#111e2c",
    color: "#dce8f3",
    border: "1px solid #30445a",
    borderRadius: 6,
    padding: "9px 12px",
    fontSize: 12,
    outline: "none",
    minWidth: 150,
  };

  return (
    <section className="panel chart-panel" style={{ marginBottom: 18 }}>
      <div
        className="chart-header"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: 14,
        }}
      >
        <div>
          <div
            className="chart-title"
            style={{ display: "flex", alignItems: "center", gap: 9 }}
          >
            <Globe2 size={18} color="#38d9e8" />
            Global Intelligence Map
          </div>
          <div className="chart-subtitle">
            Country-level performance · 1990–2024
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <label style={{ display: "grid", gap: 5 }}>
            <span className="chart-subtitle">INDICATOR</span>
            <select
              value={indicator}
              onChange={(e) => setIndicator(e.target.value)}
              style={controlStyle}
            >
              {INDICATORS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: "grid", gap: 5 }}>
            <span className="chart-subtitle">YEAR</span>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              style={controlStyle}
            >
              {YEARS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div style={{ minHeight: 500, position: "relative" }}>
        {loading ? (
          <div
            style={{
              minHeight: 500,
              display: "grid",
              placeItems: "center",
              color: "#91a4b8",
              fontSize: 13,
            }}
          >
            <span>
              <RefreshCw
                size={15}
                style={{ verticalAlign: "middle", marginRight: 9 }}
              />
              Loading global intelligence data...
            </span>
          </div>
        ) : error ? (
          <div
            style={{
              minHeight: 500,
              display: "grid",
              placeItems: "center",
              color: "#f0a0a0",
              fontSize: 13,
            }}
          >
            {error}
          </div>
        ) : ranked.length === 0 ? (
          <div
            style={{
              minHeight: 500,
              display: "grid",
              placeItems: "center",
              color: "#91a4b8",
              fontSize: 13,
            }}
          >
            No valid country observations for this indicator and year.
          </div>
        ) : (
          <Plot
            data={plotData}
            layout={layout}
            config={{
              responsive: true,
              displayModeBar: false,
              scrollZoom: false,
            }}
            style={{ width: "100%", height: 500 }}
            useResizeHandler
          />
        )}
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 8,
          padding: "7px 4px 2px",
          borderTop: "1px solid #263448",
          color: "#8295aa",
          fontSize: 10,
        }}
      >
        <span>
          {ranked.length} valid country observations · {year}
        </span>
        <span>
          Colour represents relative global percentile · Hover for actual values
        </span>
      </div>
    </section>
  );
}

export default GlobalMap;

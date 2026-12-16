import { useEffect, useMemo, useState } from "react";
import Plot from "react-plotly.js";
import { getIndicators, getTimeseries } from "../services/api";

const COLORS = [
  "#38D9E8", "#638BFF", "#E5BD69", "#53D6A0",
  "#B58BFF", "#FF8C9B", "#65C7FF", "#F5A65B",
  "#A8D76D", "#E78BCB", "#8EA5C7", "#D5DCE8",
];

const DEFAULT_INDICATOR = "gdp_constant_2020_usd";

export default function BarRace() {
  const [indicators, setIndicators] = useState([]);
  const [indicator, setIndicator] = useState(DEFAULT_INDICATOR);
  const [rows, setRows] = useState([]);
  const [topN, setTopN] = useState(10);
  const [startYear, setStartYear] = useState(1990);
  const [endYear, setEndYear] = useState(2024);
  const [speed, setSpeed] = useState(650);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    getIndicators()
      .then(response => {
        const list = Array.isArray(response.data) ? response.data : [];
        setIndicators(list);
        if (!list.some(item => item.indicator_id === DEFAULT_INDICATOR) && list.length) {
          setIndicator(list[0].indicator_id);
        }
      })
      .catch(() => setError("Could not load the indicator catalogue."));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setPlaying(false);
    setError("");

    getTimeseries(indicator, { startYear, endYear })
      .then(response => {
        if (cancelled) return;
        const valid = (Array.isArray(response.data) ? response.data : [])
          .filter(row =>
            String(row.quality_status).toUpperCase() === "VALID" &&
            Number.isFinite(Number(row.value)) &&
            row.value !== null
          );
        setRows(valid);
      })
      .catch(err => {
        if (!cancelled) {
          setRows([]);
          setError(err.response?.data?.detail || "Unable to load race data.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [indicator, startYear, endYear]);

  const selectedIndicator = indicators.find(item => item.indicator_id === indicator);

  const years = useMemo(() => {
    return [...new Set(rows.map(row => Number(row.year)))]
      .filter(year => Number.isInteger(year))
      .sort((a, b) => a - b);
  }, [rows]);

  const chart = useMemo(() => {
    if (!years.length) return null;

    const frames = years.map(year => {
      const current = rows
        .filter(row => Number(row.year) === year)
        .sort((a, b) => Number(b.value) - Number(a.value))
        .slice(0, topN);

      return {
        name: String(year),
        data: [{
          type: "bar",
          orientation: "h",
          x: current.map(row => Number(row.value)),
          y: current.map(row => row.country_name),
          text: current.map(row => new Intl.NumberFormat("en-US", {
            notation: "compact",
            maximumFractionDigits: 2,
          }).format(Number(row.value))),
          textposition: "outside",
          cliponaxis: false,
          marker: {
            color: current.map((_, index) => COLORS[index % COLORS.length]),
            line: { width: 0 },
          },
          hovertemplate: "%{y}<br>%{x:,.3s}<extra></extra>",
        }],
        layout: {
          title: {
            text: `<b>${year}</b>`,
            x: 0.96,
            xanchor: "right",
            font: { size: 38, color: "rgba(56,217,232,.75)" },
          },
          yaxis: { autorange: "reversed", categoryorder: "array", categoryarray: current.map(row => row.country_name) },
        },
      };
    });

    const first = frames[0].data[0];

    return {
      data: [first],
      frames,
      layout: {
        autosize: true,
        height: 480,
        paper_bgcolor: "rgba(0,0,0,0)",
        plot_bgcolor: "rgba(0,0,0,0)",
        margin: { l: 125, r: 75, t: 65, b: 55 },
        font: { family: "DM Sans, sans-serif", color: "#AAB8CC" },
        xaxis: {
          gridcolor: "rgba(148,170,200,.12)",
          zeroline: false,
          tickfont: { color: "#8291A8", size: 10 },
          title: { text: selectedIndicator?.unit || "", font: { size: 10, color: "#8291A8" } },
        },
        yaxis: {
          autorange: "reversed",
          tickfont: { color: "#E8EDF5", size: 12 },
          showgrid: false,
        },
        showlegend: false,
        hoverlabel: { bgcolor: "#142238", bordercolor: "#38D9E8", font: { color: "white" } },
        updatemenus: [{
          type: "buttons",
          direction: "left",
          x: 0,
          y: -0.17,
          buttons: [
            {
              label: "▶ PLAY",
              method: "animate",
              args: [null, {
                fromcurrent: true,
                frame: { duration: speed, redraw: true },
                transition: { duration: Math.min(speed * 0.65, 400), easing: "cubic-in-out" },
              }],
            },
            {
              label: "Ⅱ PAUSE",
              method: "animate",
              args: [[null], {
                mode: "immediate",
                frame: { duration: 0, redraw: false },
                transition: { duration: 0 },
              }],
            },
          ],
        }],
        sliders: [{
          active: 0,
          x: 0.22,
          y: -0.17,
          len: 0.76,
          currentvalue: { prefix: "YEAR  ", font: { color: "#38D9E8", size: 12 } },
          pad: { t: 35 },
          steps: frames.map(frame => ({
            label: frame.name,
            method: "animate",
            args: [[frame.name], {
              mode: "immediate",
              frame: { duration: 0, redraw: true },
              transition: { duration: 0 },
            }],
          })),
        }],
      },
      config: {
        responsive: true,
        displayModeBar: true,
        displaylogo: false,
        modeBarButtonsToRemove: ["lasso2d", "select2d"],
      },
    };
  }, [rows, years, topN, speed, selectedIndicator]);

  const currentYear = years.length ? years[years.length - 1] : "—";

  return (
    <section className="panel chart-panel race-panel">
      <div className="chart-header race-heading">
        <div>
          <div className="eyebrow">CHRONOS · HISTORICAL RANKING ENGINE</div>
          <h2 className="race-title">The Global Race</h2>
          <div className="chart-subtitle">
            Watch national leadership evolve through time.
          </div>
        </div>
        <div className="race-year-badge">{startYear} — {endYear}</div>
      </div>

      <div className="race-controls">
        <label>
          <span>INDICATOR</span>
          <select value={indicator} onChange={event => setIndicator(event.target.value)}>
            {indicators.map(item => (
              <option key={item.indicator_id} value={item.indicator_id}>
                {item.indicator_name}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>TOP COUNTRIES</span>
          <select value={topN} onChange={event => setTopN(Number(event.target.value))}>
            {[5, 10, 15, 20].map(value => (
              <option key={value} value={value}>Top {value}</option>
            ))}
          </select>
        </label>

        <label>
          <span>ANIMATION SPEED</span>
          <select value={speed} onChange={event => setSpeed(Number(event.target.value))}>
            <option value={1100}>Cinematic</option>
            <option value={650}>Normal</option>
            <option value={300}>Fast</option>
          </select>
        </label>
      </div>

      <div className="race-range">
        <label>
          <span>FROM {startYear}</span>
          <input type="range" min="1990" max={endYear - 1} value={startYear}
            onChange={event => setStartYear(Number(event.target.value))} />
        </label>
        <label>
          <span>TO {endYear}</span>
          <input type="range" min={startYear + 1} max="2024" value={endYear}
            onChange={event => setEndYear(Number(event.target.value))} />
        </label>
      </div>

      <div className="race-chart">
        {loading ? <div className="loading-state">Loading historical observations…</div>
          : error ? <div className="error-state">{error}</div>
          : !chart ? <div className="empty-state">No valid observations are available for this indicator and period.</div>
          : <Plot
              data={chart.data}
              layout={chart.layout}
              frames={chart.frames}
              config={chart.config}
              useResizeHandler
              style={{ width: "100%", height: "100%" }}
            />}
      </div>

      <div className="race-footer">
        <span>{selectedIndicator?.indicator_name || "Loading indicator…"}</span>
        <span>{rows.length.toLocaleString()} valid observations · Latest year: {currentYear}</span>
      </div>
      <div className="race-disclaimer">
        Rankings are calculated from valid observed values for each year. Missing observations are not imputed.
      </div>
    </section>
  );
}

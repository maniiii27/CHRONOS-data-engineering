import { useEffect, useMemo, useState } from "react";
import Plot from "react-plotly.js";
import {
  RefreshCw, ShieldCheck, Database, Globe2, AlertTriangle,
  Activity, Layers3, Clock3, CheckCircle2, BarChart3
} from "lucide-react";
import { getIndicators, getCountries, getTimeseries } from "../services/api";

const C = {
  cyan: "#38d9e8", green: "#53d6a0", gold: "#e5bd69",
  red: "#ff7585", blue: "#789cff", purple: "#a78bfa",
  muted: "#94a3b8",
};

const panel = {
  background: "linear-gradient(145deg,#142338,#101b2c)",
  border: "1px solid rgba(148,170,200,.14)",
  borderRadius: 15, padding: 21, minWidth: 0,
  maxWidth: "100%", boxSizing: "border-box",
};
const fmt = n => new Intl.NumberFormat("en-US").format(n || 0);
const percent = (n, d) => d ? n / d * 100 : 0;
const plotBase = {
  paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#aab9cc", family: "DM Sans, sans-serif", size: 11 },
  autosize: true,
};
const plotConfig = { displayModeBar: false, responsive: true, displaylogo: false };

const statusColor = status => {
  if (status === "VALID") return C.green;
  if (status.includes("NEAREST")) return C.blue;
  if (status.includes("MISSING")) return C.gold;
  return C.red;
};
const readableStatus = status => {
  if (status === "VALID") return "Valid";
  if (status.includes("NEAREST")) return "Nearest-year";
  if (status.includes("MISSING_DOUBLE")) return "Missing double";
  if (status.includes("MISSING_VALUE")) return "Missing value";
  return status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
};

function SectionTitle({ title, subtitle, icon: Icon }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 11, marginBottom: 16 }}>
      {Icon && <div style={{
        width: 35, height: 35, borderRadius: 10,
        background: "rgba(56,217,232,.10)", display: "grid",
        placeItems: "center", color: C.cyan, flexShrink: 0,
      }}><Icon size={17} /></div>}
      <div style={{ minWidth: 0 }}>
        <div style={{ color: "#e7edf7", fontWeight: 700, fontSize: 14 }}>{title}</div>
        {subtitle && <div style={{ color: C.muted, fontSize: 11, marginTop: 4 }}>{subtitle}</div>}
      </div>
    </div>
  );
}

function MetricCard({ label, value, note, icon: Icon, color, progress }) {
  return (
    <div style={{ ...panel, position: "relative", overflow: "hidden", padding: 19 }}>
      <div style={{
        position: "absolute", right: -15, top: -25, width: 105, height: 105,
        borderRadius: "50%", background: `${color}12`, filter: "blur(5px)",
      }} />
      <div style={{ display: "flex", justifyContent: "space-between", position: "relative" }}>
        <span style={{ color: C.muted, fontSize: 11 }}>{label}</span>
        <Icon size={17} color={color} />
      </div>
      <div style={{
        color, fontSize: 29, fontWeight: 750, letterSpacing: "-1px",
        marginTop: 13, position: "relative",
      }}>{value}</div>
      <div style={{ color: C.muted, fontSize: 10, marginTop: 5, position: "relative" }}>{note}</div>
      {progress !== undefined && <div style={{
        height: 4, background: "#26374b", borderRadius: 5,
        marginTop: 15, overflow: "hidden",
      }}><div style={{
        height: "100%", width: `${Math.min(100, progress)}%`,
        background: color, borderRadius: 5,
      }} /></div>}
    </div>
  );
}

export default function DataQuality() {
  const [indicators, setIndicators] = useState([]);
  const [countries, setCountries] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState(null);

  async function loadData() {
    setLoading(true);
    setError("");
    try {
      const [ir, cr] = await Promise.all([getIndicators(), getCountries()]);
      const indicatorList = Array.isArray(ir.data) ? ir.data : [];
      setIndicators(indicatorList);
      setCountries(Array.isArray(cr.data) ? cr.data : []);
      const collected = [];
      for (let i = 0; i < indicatorList.length; i += 3) {
        const batch = indicatorList.slice(i, i + 3);
        const responses = await Promise.all(batch.map(item =>
          getTimeseries(item.indicator_id, { startYear: 1990, endYear: 2024 })
        ));
        responses.forEach((response, index) => collected.push({
          indicator: batch[index],
          rows: Array.isArray(response.data) ? response.data : [],
        }));
      }
      setResults(collected);
      setUpdated(new Date());
    } catch (e) {
      console.error(e);
      setError(e.response?.data?.detail || e.message || "Unable to load the data quality report.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, []);

  const report = useMemo(() => {
    const rows = results.flatMap(r => r.rows);
    const statuses = {};
    const sourceCounts = {};
    const yearCounts = {};
    const indicatorStats = [];

    rows.forEach(row => {
      const status = String(row.quality_status || "UNSPECIFIED").toUpperCase();
      statuses[status] = (statuses[status] || 0) + 1;
      const source = row.source_id || "UNSPECIFIED";
      sourceCounts[source] = (sourceCounts[source] || 0) + 1;
    });

    results.forEach(({ indicator, rows: data }) => {
      const valid = data.filter(r => String(r.quality_status || "").toUpperCase() === "VALID").length;
      const missing = data.filter(r =>
        r.value === null || r.value === undefined || r.value === "" ||
        !Number.isFinite(Number(r.value))
      ).length;
      const dataYears = data.map(r => Number(r.year)).filter(Number.isFinite);
      const countrySet = new Set(data.map(r => r.entity_id).filter(Boolean));
      const sources = {};
      data.forEach(row => {
        const source = row.source_id || "UNSPECIFIED";
        sources[source] = (sources[source] || 0) + 1;
        const year = Number(row.year);
        if (!yearCounts[indicator.indicator_id]) yearCounts[indicator.indicator_id] = {};
        if (Number.isFinite(year)) {
          yearCounts[indicator.indicator_id][year] =
            (yearCounts[indicator.indicator_id][year] || 0) + 1;
        }
      });
      indicatorStats.push({
        ...indicator, total: data.length, valid, missing,
        validPct: percent(valid, data.length), countries: countrySet.size,
        minYear: dataYears.length ? Math.min(...dataYears) : null,
        maxYear: dataYears.length ? Math.max(...dataYears) : null,
        sources,
      });
    });

    const valid = statuses.VALID || 0;
    const missing = rows.filter(r =>
      r.value === null || r.value === undefined || r.value === "" ||
      !Number.isFinite(Number(r.value))
    ).length;
    const dataYears = rows.map(r => Number(r.year)).filter(Number.isFinite);
    return {
      total: rows.length, valid, validPct: percent(valid, rows.length), missing,
      statuses, sourceCounts, indicatorStats, yearCounts,
      countryCount: new Set(rows.map(r => r.entity_id).filter(Boolean)).size,
      minYear: dataYears.length ? Math.min(...dataYears) : null,
      maxYear: dataYears.length ? Math.max(...dataYears) : null,
    };
  }, [results]);

  const statusEntries = Object.entries(report.statuses).sort((a, b) => b[1] - a[1]);
  const sourceEntries = Object.entries(report.sourceCounts).sort((a, b) => b[1] - a[1]);
  const years = Array.from({ length: 35 }, (_, i) => 1990 + i);
  const heatmapCounts = report.indicatorStats.map(item =>
    years.map(year => report.yearCounts[item.indicator_id]?.[year] || 0)
  );
  // Scale each indicator against its own busiest year to make temporal patterns visible.
  const heatmap = heatmapCounts.map(row => {
    const rowMax = Math.max(1, ...row);
    return row.map(value => value / rowMax * 100);
  });
  const totalNonValid = report.total - report.valid;

  if (loading) return (
    <div style={{ ...panel, minHeight: 230, display: "grid", placeItems: "center", textAlign: "center" }}>
      <div>
        <RefreshCw size={25} color={C.cyan} />
        <div style={{ color: "#e7edf7", marginTop: 15, fontWeight: 650 }}>Analysing CHRONOS data integrity</div>
        <div style={{ color: C.muted, fontSize: 12, marginTop: 7 }}>
          Inspecting 12 indicators across the 1990–2024 data window…
        </div>
        <div style={{ color: C.cyan, fontSize: 10, marginTop: 13 }}>LIVE DATABASE INSPECTION</div>
      </div>
    </div>
  );

  if (error) return (
    <div style={{ ...panel, textAlign: "center", padding: 45 }}>
      <AlertTriangle size={28} color={C.gold} />
      <h3 style={{ color: "#e7edf7" }}>Data quality report unavailable</h3>
      <p style={{ color: C.muted, fontSize: 12 }}>{String(error)}</p>
      <button className="primary-button" onClick={loadData}><RefreshCw size={13} /> Retry</button>
    </div>
  );

  return (
    <div className="data-quality-page" style={{ display: "grid", gap: 21, width: "100%", minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={{ color: C.cyan, fontSize: 9, letterSpacing: 2, fontWeight: 700 }}>DATA GOVERNANCE / LIVE MONITORING</div>
          <div style={{ color: "#eaf0f9", fontSize: 19, fontWeight: 750, marginTop: 5 }}>Data health intelligence</div>
          <div style={{ color: C.muted, fontSize: 11, marginTop: 4 }}>
            Quality, coverage and provenance across the CHRONOS database
          </div>
        </div>
        <button className="primary-button" onClick={loadData} disabled={loading}>
          <RefreshCw size={12} /> Refresh report
        </button>
      </div>

      <div className="kpi-grid">
        <MetricCard label="Records inspected" value={fmt(report.total)} note="Across 12 indicator requests" icon={Database} color={C.cyan} />
        <MetricCard label="Valid observations" value={fmt(report.valid)} note={`${report.validPct.toFixed(1)}% of inspected records`} icon={CheckCircle2} color={C.green} progress={report.validPct} />
        <MetricCard label="Non-valid status" value={fmt(totalNonValid)} note={`${(100 - report.validPct).toFixed(1)}% of inspected records`} icon={AlertTriangle} color={C.gold} />
        <MetricCard label="Countries with data" value={fmt(report.countryCount)} note={`${fmt(countries.length)} in API country catalogue`} icon={Globe2} color={C.blue} />
      </div>

      <div className="chart-grid">
        <section style={panel}>
          <SectionTitle title="Overall data health" subtitle="Share of observations explicitly marked VALID" icon={ShieldCheck} />
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(120px, .8fr)", alignItems: "center", gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <Plot data={[{
                type: "indicator", mode: "gauge+number", value: report.validPct,
                number: { suffix: "%", font: { size: 30, color: C.green, family: "DM Sans" } },
                gauge: {
                  axis: { range: [0, 100], visible: false },
                  bar: { color: C.green, thickness: 0.25 }, bgcolor: "#1d2d42", borderwidth: 0,
                  steps: [
                    { range: [0, 60], color: "#293246" },
                    { range: [60, 85], color: "#26394a" },
                    { range: [85, 100], color: "#1d3d43" },
                  ],
                },
              }]} layout={{ ...plotBase, height: 205, margin: { l: 12, r: 12, t: 10, b: 5 } }}
              config={plotConfig} style={{ width: "100%" }} useResizeHandler />
            </div>
            <div style={{ display: "grid", gap: 15 }}>
              <div><div style={{ color: C.green, fontSize: 22, fontWeight: 750 }}>{fmt(report.valid)}</div><div style={{ color: C.muted, fontSize: 10 }}>Valid records</div></div>
              <div><div style={{ color: C.gold, fontSize: 22, fontWeight: 750 }}>{fmt(totalNonValid)}</div><div style={{ color: C.muted, fontSize: 10 }}>Other quality statuses</div></div>
              <div style={{ color: C.muted, fontSize: 10, lineHeight: 1.6 }}>Based on returned API records, not a subjective quality rating.</div>
            </div>
          </div>
        </section>

        <section style={panel}>
          <SectionTitle title="Quality status composition" subtitle="Share of records by reported quality status" icon={Activity} />
          {statusEntries.length ? <Plot
            data={[{
              type: "bar", orientation: "h",
              y: statusEntries.map(([name]) => readableStatus(name)),
              x: statusEntries.map(([, value]) => percent(value, report.total)),
              marker: { color: statusEntries.map(([name]) => statusColor(name)), cornerradius: 5 },
              customdata: statusEntries.map(([, value]) => value),
              text: statusEntries.map(([, value]) => `${percent(value, report.total).toFixed(1)}%`),
              textposition: "outside", cliponaxis: false,
              hovertemplate: "%{y}<br>%{x:.1f}% · %{customdata:,} records<extra></extra>",
            }]}
            layout={{
              ...plotBase, height: 270,
              margin: { l: 145, r: 55, t: 8, b: 35 },
              xaxis: {
                range: [0, Math.min(115, Math.max(10, ...statusEntries.map(([, v]) => percent(v, report.total))) * 1.22)],
                ticksuffix: "%", gridcolor: "rgba(148,170,200,.10)", zeroline: false,
              },
              yaxis: { autorange: "reversed", automargin: true }, showlegend: false,
            }}
            config={plotConfig} style={{ width: "100%" }} useResizeHandler
          /> : <div style={{ color: C.muted, padding: 35, textAlign: "center" }}>No quality status records returned.</div>}
        </section>
      </div>

      <section style={panel}>
        <SectionTitle title="Historical data coverage" subtitle="Relative observation coverage by indicator and year · 1990–2024" icon={Layers3} />
        <Plot data={[{
          type: "heatmap", x: years,
          y: report.indicatorStats.map(item => item.indicator_name),
          z: heatmap, zmin: 0, zmax: 100,
          colorscale: [
            [0, "#172338"], [0.15, "#263b59"], [0.35, "#17677c"],
            [0.65, "#20a5b5"], [1, "#a4f0e5"],
          ],
          colorbar: {
            title: { text: "Relative<br>coverage", font: { color: C.muted, size: 10 } },
            ticksuffix: "%", tickfont: { color: C.muted, size: 9 }, outlinewidth: 0,
          },
          hovertemplate: "<b>%{y}</b><br>Year: %{x}<br>Relative coverage: %{z:.1f}%<extra></extra>",
        }]} layout={{
          ...plotBase, height: 390, margin: { l: 225, r: 65, t: 8, b: 55 },
          xaxis: { tickmode: "linear", dtick: 2, gridcolor: "rgba(148,170,200,.07)", zeroline: false, title: "Year" },
          yaxis: { autorange: "reversed", automargin: true },
        }} config={plotConfig} style={{ width: "100%" }} useResizeHandler />
        <div style={{ color: C.muted, fontSize: 10, lineHeight: 1.6 }}>
          Each indicator is scaled against its own highest-observation year. Dark cells mean no records were returned.
          This is relative coverage, not a percentage of all expected countries.
        </div>
      </section>

      <section style={panel}>
        <SectionTitle title="Source intelligence" subtitle="Actual record contributions by source identifier" icon={Globe2} />
        <div className="kpi-grid">
          {sourceEntries.map(([source, count], index) => {
            const colors = [C.cyan, C.purple, C.gold, C.blue];
            const color = colors[index % colors.length];
            return <div key={source} style={{
              background: "linear-gradient(145deg,#192b40,#122033)",
              border: `1px solid ${color}40`, borderRadius: 12, padding: 17, minWidth: 0,
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <span style={{ color, fontSize: 13, fontWeight: 750, overflowWrap: "anywhere" }}>{source}</span>
                <Database size={16} color={color} />
              </div>
              <div style={{ color: "#eaf0f9", fontSize: 25, fontWeight: 750, marginTop: 13 }}>{fmt(count)}</div>
              <div style={{ color: C.muted, fontSize: 10, marginTop: 4 }}>{percent(count, report.total).toFixed(1)}% of inspected records</div>
              <div style={{ height: 4, borderRadius: 4, background: "#26374b", marginTop: 13, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${percent(count, report.total)}%`, background: color }} />
              </div>
            </div>;
          })}
        </div>
      </section>

      <section style={panel}>
        <SectionTitle title="Indicator quality comparison" subtitle="Share of observations marked VALID for each indicator" icon={BarChart3} />
        <Plot data={[{
          type: "bar", orientation: "h",
          y: report.indicatorStats.map(item => item.indicator_name),
          x: report.indicatorStats.map(item => item.validPct),
          marker: {
            color: report.indicatorStats.map(item => item.validPct >= 90 ? C.green : item.validPct >= 70 ? C.cyan : C.gold),
            cornerradius: 5,
          },
          text: report.indicatorStats.map(item => `${item.validPct.toFixed(1)}%`),
          textposition: "outside", cliponaxis: false,
          hovertemplate: "%{y}<br>Valid: %{x:.1f}%<extra></extra>",
        }]} layout={{
          ...plotBase, height: 390, margin: { l: 210, r: 60, t: 8, b: 40 },
          xaxis: { range: [0, 112], ticksuffix: "%", gridcolor: "rgba(148,170,200,.10)", zeroline: false },
          yaxis: { autorange: "reversed", automargin: true },
        }} config={plotConfig} style={{ width: "100%" }} useResizeHandler />
      </section>

      <section style={panel}>
        <SectionTitle title="Indicator-level quality register" subtitle="Detailed coverage, validity, missing values and provenance" icon={Database} />
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr>
              <th>INDICATOR</th><th>CATEGORY</th><th>UNIT</th><th>RECORDS</th>
              <th>VALID</th><th>VALID %</th><th>MISSING</th><th>COUNTRIES</th>
              <th>YEAR COVERAGE</th><th>SOURCES</th>
            </tr></thead>
            <tbody>{report.indicatorStats.map(item => <tr key={item.indicator_id}>
              <td>{item.indicator_name}</td><td>{item.category}</td>
              <td className="mono">{item.unit || "—"}</td>
              <td className="mono">{fmt(item.total)}</td>
              <td className="mono accent-green">{fmt(item.valid)}</td>
              <td className="mono">{item.validPct.toFixed(1)}%</td>
              <td className="mono accent-gold">{fmt(item.missing)}</td>
              <td className="mono">{fmt(item.countries)}</td>
              <td className="mono">{item.minYear && item.maxYear ? `${item.minYear}–${item.maxYear}` : "—"}</td>
              <td className="mono">{Object.keys(item.sources).length}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>

      <section style={{
        ...panel, borderColor: "rgba(229,189,105,.27)",
        background: "linear-gradient(145deg,#1b2938,#121e2e)",
      }}>
        <SectionTitle title="Methodology & interpretation" subtitle="How to read this report" icon={ShieldCheck} />
        <div style={{ display: "grid", gap: 12, color: C.muted, fontSize: 11, lineHeight: 1.75 }}>
          <div>• Validity is determined exclusively by the quality_status field. Only records marked VALID count as valid.</div>
          <div>• Missing values are counted separately when the observation value is null, empty or non-numeric. Missingness is not automatically equivalent to an invalid quality status.</div>
          <div>• The heatmap uses a relative scale: each indicator's yearly record count is compared with that indicator's own busiest year.</div>
          <div>• Source contributions are calculated using source_id from returned observations.</div>
          <div>• The time-series API returns ranking-eligible countries. This report does not estimate excluded-country counts.</div>
          <div>• The 12 indicator datasets are inspected through separate API requests. Their combined record count is not the total number of unique database observations.</div>
        </div>
        <div style={{
          marginTop: 19, paddingTop: 14, borderTop: "1px solid rgba(148,170,200,.13)",
          display: "flex", justifyContent: "space-between", flexWrap: "wrap",
          gap: 10, color: C.muted, fontSize: 10,
        }}>
          <span><Clock3 size={12} style={{ verticalAlign: "middle", marginRight: 5 }} />Last refreshed: {updated?.toLocaleTimeString() || "—"}</span>
          <span>Observation window: {report.minYear ?? "—"}–{report.maxYear ?? "—"}</span>
          <span>{indicators.length} indicators · {sourceEntries.length} source identifiers</span>
        </div>
      </section>
    </div>
  );
}
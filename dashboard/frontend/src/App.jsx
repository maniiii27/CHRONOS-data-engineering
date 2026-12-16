
import { useEffect, useMemo, useState } from "react";

import {
  Activity,
  TrendingUp,
  Globe2,
  Landmark,
  ArrowLeftRight,
  Lightbulb,
  GitBranch,
  ShieldCheck,
  Database,
  RefreshCw,
  Clock3,
  Zap,
} from "lucide-react";

import {
  getHealth,
  getOverview,
  getIndicators,
  getCountries,
} from "./services/api";

import "./App.css";

import BarRace from "./components/BarRace";
import GlobalMap from "./components/GlobalMap";
import Economy from "./pages/Economy";
import Trade from "./pages/Trade";
import Innovation from "./pages/Innovation";
import Correlation from "./pages/Correlation";
import DataQuality from "./pages/DataQuality";
import GDPImpact from "./pages/GDPImpact";
import GlobalIntelligence from "./pages/GlobalIntelligence";


const NAV = [
  { id: "overview", label: "Overview", icon: Globe2 },
  { id: "economy", label: "Economy", icon: Landmark },
  { id: "trade", label: "International Trade", icon: ArrowLeftRight },
  { id: "innovation", label: "Innovation", icon: Lightbulb },
  { id: "correlation", label: "Correlation Analysis", icon: GitBranch },
  { id: "quality", label: "Data Quality", icon: ShieldCheck },
  { id: "gdpimpact", label: "GDP Impact Analysis", icon: TrendingUp },
  { id: "globalintel", label: "Global Economic Intelligence", icon: Globe2 },
];


const PAGES = {
  overview: [
    "GLOBAL INTELLIGENCE PLATFORM",
    "The Global Landscape",
    "Tracking the evolution of economic, industrial and technological leadership across nations.",
  ],
  economy: [
    "01 / ECONOMIC INTELLIGENCE",
    "Economic Power",
    "Explore GDP, income levels and real economic growth across countries and decades.",
  ],
  trade: [
    "02 / INTERNATIONAL COMMERCE",
    "Global Trade",
    "Examine merchandise exports, imports, trade balances and international openness.",
  ],
  innovation: [
    "03 / TECHNOLOGICAL LEADERSHIP",
    "Innovation & Research",
    "Track patent activity, research investment and scientific publication output.",
  ],
  correlation: [
    "04 / QUANTITATIVE ANALYSIS",
    "Correlation Intelligence",
    "Investigate relationships between economic performance, trade and innovation.",
  ],
  quality: [
    "05 / DATA GOVERNANCE",
    "Data Integrity",
    "Inspect data coverage, provenance, validity and country-level eligibility.",
  ],
  globalintel: [
    "07 / GLOBAL PERFORMANCE",
    "Global Economic Intelligence",
    "Explore country-level growth, compare economic indicators and rank global performance.",
  ],
  gdpimpact: [
    "06 / QUANTITATIVE RESEARCH",
    "GDP Impact Analysis",
    "Measure how innovation, research investment and trade relate to economic growth.",
  ],
};


const number = (value) =>
  value == null || !Number.isFinite(Number(value))
    ? "—"
    : new Intl.NumberFormat("en-US", {
        maximumFractionDigits: 0,
      }).format(value);


function Metric({ label, value, foot, accent, icon: Icon }) {
  return (
    <div className="panel kpi">
      <div className="kpi-label">{label}</div>
      <div className={`kpi-value ${accent}`}>{value}</div>
      <div className="kpi-foot">{foot}</div>

      <Icon
        size={19}
        style={{
          position: "absolute",
          right: 18,
          top: 18,
          opacity: 0.35,
        }}
      />
    </div>
  );
}


export default function App() {
  const [active, setActive] = useState("overview");
  const [health, setHealth] = useState("checking");
  const [overview, setOverview] = useState(null);
  const [indicators, setIndicators] = useState([]);
  const [countries, setCountries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");


  async function load() {
    setLoading(true);
    setError("");

    try {
      const [h, o, i, c] = await Promise.all([
        getHealth(),
        getOverview(),
        getIndicators(),
        getCountries(),
      ]);

      setHealth(
        h.data?.status === "healthy" ? "online" : "warning"
      );

      setOverview(o.data);

      setIndicators(
        Array.isArray(i.data) ? i.data : []
      );

      setCountries(
        Array.isArray(c.data) ? c.data : []
      );

    } catch (e) {
      console.error(e);

      setHealth("offline");

      setError(
        e.response?.data?.detail ||
        e.message ||
        "Unable to connect to CHRONOS API."
      );

    } finally {
      setLoading(false);
    }
  }


  useEffect(() => {
    load();
  }, []);


  const metrics = useMemo(
    () => [
      [
        "Total observations",
        number(overview?.total_observations),
        "Database records",
        "accent-cyan",
        Database,
      ],
      [
        "Countries represented",
        number(overview?.countries_with_data),
        "Ranking-eligible countries",
        "accent-blue",
        Globe2,
      ],
      [
        "Indicators tracked",
        number(overview?.indicators_with_data),
        "Analytical dimensions",
        "accent-gold",
        Activity,
      ],
      [
        "Coverage period",
        overview?.first_year && overview?.last_year
          ? `${overview.first_year}–${overview.last_year}`
          : "—",
        "Available observation years",
        "accent-green",
        Clock3,
      ],
    ],
    [overview]
  );


  const page = PAGES[active];


  return (
    <div className="app-shell">

      {/* SIDEBAR */}

      <aside className="sidebar">

        <div className="brand">
          <div className="brand-mark">
            <Globe2 size={22} />
          </div>

          <div>
            <div className="brand-name">CHRONOS</div>
            <div className="brand-sub">
              GLOBAL INTELLIGENCE
            </div>
          </div>
        </div>


        <div className="nav-label">
          INTELLIGENCE MODULES
        </div>


        <nav className="nav-list">
          {NAV.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`nav-item ${
                active === id ? "active" : ""
              }`}
              onClick={() => setActive(id)}
            >
              <Icon />
              <span>{label}</span>
            </button>
          ))}
        </nav>


        <div className="sidebar-bottom">
          <div className="system-status">
            <span className="status-dot" />
            CHRONOS INTELLIGENCE SYSTEM
          </div>

          <div
            className="brand-sub"
            style={{ marginTop: 10 }}
          >
            DATA WINDOW · 1990—2024
          </div>
        </div>

      </aside>


      {/* MAIN CONTENT */}

      <main className="main-area">

        {/* TOP BAR */}

        <header className="topbar">

          <div className="breadcrumb">
            CHRONOS
            <span className="accent-cyan"> / </span>
            <strong>
              {NAV.find((n) => n.id === active)?.label}
            </strong>
          </div>


          <div className="topbar-right">

            <div className="live-pill">
              <span
                className="status-dot"
                style={{
                  background:
                    health === "online"
                      ? "#53d6a0"
                      : health === "checking"
                      ? "#e5bd69"
                      : "#ff7585",
                }}
              />

              {health === "online"
                ? "SYSTEM ONLINE"
                : health === "checking"
                ? "CONNECTING"
                : "API OFFLINE"}
            </div>


            <button
              className="primary-button"
              onClick={load}
              disabled={loading}
            >
              <RefreshCw size={12} />
              Refresh
            </button>

          </div>

        </header>


        {/* PAGE CONTENT */}

        <div className="content">

          {/* PAGE HEADING */}

          <section className="page-heading">

            <div>
              <div className="eyebrow">
                {page[0]}
              </div>

              <h1 className="page-title">
                {page[1]}
              </h1>

              <p className="page-description">
                {page[2]}
              </p>
            </div>


            <div className="year-tag">
              1990 — 2024
            </div>

          </section>


          {/* OVERVIEW PAGE */}

          {active === "overview" && (
            <>

              <div className="section-heading">
                <div className="section-title">
                  Database at a glance
                </div>

                <div className="section-note">
                  LIVE BACKEND METRICS
                </div>
              </div>


              {loading && !overview ? (
                <div className="panel loading-state">
                  Connecting to CHRONOS intelligence database…
                </div>

              ) : error && !overview ? (
                <div className="panel error-state">
                  {error}
                  <p>
                    Check that FastAPI is running on port 8000.
                  </p>
                </div>

              ) : (
                <div className="kpi-grid">
                  {metrics.map(
                    ([label, value, foot, accent, icon]) => (
                      <Metric
                        key={label}
                        {...{
                          label,
                          value,
                          foot,
                          accent,
                          icon,
                        }}
                      />
                    )
                  )}
                </div>
              )}


              <BarRace />

              <GlobalMap />


              <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
<section className="panel chart-panel">

                  <div className="chart-header">

                    <div>
                      <div className="chart-title">
                        Intelligence coverage
                      </div>

                      <div className="chart-subtitle">
                        Connected analytical dimensions
                      </div>
                    </div>

                    <Activity size={17} color="#e5bd69" />

                  </div>


                  <div
                    style={{
                      display: "grid",
                      gap: 16,
                      padding: "20px 5px",
                    }}
                  >

                    {["economy", "trade", "innovation"].map(
                      (category) => {
                        const count = indicators.filter(
                          (i) => i.category === category
                        ).length;

                        return (
                          <div key={category}>

                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                fontSize: 11,
                                marginBottom: 8,
                              }}
                            >
                              <span>
                                {category[0].toUpperCase() +
                                  category.slice(1)}{" "}
                                indicators
                              </span>

                              <span className="mono accent-cyan">
                                {count}
                              </span>
                            </div>


                            <div
                              style={{
                                height: 5,
                                background: "#263448",
                                borderRadius: 8,
                              }}
                            >
                              <div
                                style={{
                                  width: `${
                                    indicators.length
                                      ? (count / indicators.length) * 100
                                      : 0
                                  }%`,
                                  height: "100%",
                                  background: "#38d9e8",
                                  borderRadius: 8,
                                }}
                              />
                            </div>

                          </div>
                        );
                      }
                    )}

                  </div>

                </section>

              </div>


              <div className="section-heading">
                <div className="section-title">
                  Data environment
                </div>

                <div className="section-note">
                  CURRENT API RESPONSE
                </div>
              </div>


              <section className="panel chart-panel table-wrap">

                <table className="data-table">

                  <thead>
                    <tr>
                      <th>COMPONENT</th>
                      <th>STATUS</th>
                      <th>RECORDS / ENTITIES</th>
                    </tr>
                  </thead>


                  <tbody>

                    <tr>
                      <td>FastAPI backend</td>
                      <td className="accent-green">
                        {health.toUpperCase()}
                      </td>
                      <td className="mono">Port 8000</td>
                    </tr>


                    <tr>
                      <td>MySQL observations</td>
                      <td>
                        {overview ? "CONNECTED" : "—"}
                      </td>
                      <td className="mono">
                        {number(overview?.total_observations)}
                      </td>
                    </tr>


                    <tr>
                      <td>Indicator catalogue</td>
                      <td>
                        {indicators.length ? "LOADED" : "—"}
                      </td>
                      <td className="mono">
                        {indicators.length}
                      </td>
                    </tr>


                    <tr>
                      <td>Country coverage</td>
                      <td>
                        {countries.length ? "LOADED" : "—"}
                      </td>
                      <td className="mono">
                        {countries.length}
                      </td>
                    </tr>

                  </tbody>

                </table>

              </section>

            </>
          )}


          {/* ANALYTICAL MODULES */}

          {active === "economy" && <Economy />}

          {active === "trade" && <Trade />}

          {active === "innovation" && <Innovation />}

          {active === "correlation" && <Correlation />}

          {active === "quality" && <DataQuality />}
          {active === "gdpimpact" && <GDPImpact />}
          {active === "globalintel" && <GlobalIntelligence />}


          {/* FOOTER */}

          <footer
            style={{
              marginTop: 35,
              paddingTop: 17,
              borderTop: "1px solid rgba(148,170,200,.12)",
              display: "flex",
              justifyContent: "space-between",
              color: "#64748b",
              font: "9px 'DM Mono', monospace",
            }}
          >
            <span>
              CHRONOS · GLOBAL ECONOMIC & TECHNOLOGICAL INTELLIGENCE
            </span>

            <span>
              1990—2024 · VERSION 1.0
            </span>
          </footer>

        </div>

      </main>

    </div>
  );
}


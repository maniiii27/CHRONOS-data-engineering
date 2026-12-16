import streamlit as st
import pandas as pd
import numpy as np
import plotly.express as px
import plotly.graph_objects as go
import requests

# ============================================================
# CHRONOS | GLOBAL LEADERSHIP INTELLIGENCE
# ============================================================

st.set_page_config(
    page_title="CHRONOS | Global Intelligence",
    page_icon="🌐",
    layout="wide",
    initial_sidebar_state="expanded",
)

API_URL = "http://100.78.95.124:8000"
START_YEAR, END_YEAR = 1990, 2024

FOCUS_COUNTRIES = {
    "USA": "United States",
    "CHN": "China",
    "DEU": "Germany",
    "JPN": "Japan",
    "IND": "India",
    "GBR": "United Kingdom",
    "FRA": "France",
    "ITA": "Italy",
    "CAN": "Canada",
    "BRA": "Brazil",
}

INDICATORS = {
    "gdp_growth_pct": ("Annual GDP growth", "Economy", "%"),
    "patent_applications": ("Annual patent applications", "Innovation", "Applications"),
    "merchandise_exports_usd": ("Merchandise exports", "Trade", "USD"),
    "merchandise_imports_usd": ("Merchandise imports", "Trade", "USD"),
    "gdp_current_usd": ("Nominal GDP", "Economy", "USD"),
    "gdp_per_capita_usd": ("Nominal GDP per capita", "Economy", "USD/person"),
    "patent_applications_per_million": ("Patent applications per million", "Innovation", "Applications/million"),
    "population": ("Population", "Supporting", "Persons"),
    "gdp_constant_2020_usd": ("Real GDP", "Economy", "USD (2020 prices)"),
    "gdp_per_capita_constant_2020_usd": ("Real GDP per capita", "Economy", "USD/person (2020 prices)"),
    "research_spending_gdp_pct": ("Research spending as % of GDP", "Innovation", "%"),
    "scientific_publications_per_million": ("Scientific publications per million", "Innovation", "Articles/million"),
}

PAIRS = [
    ("gdp_current_usd", "merchandise_exports_usd", "GDP vs merchandise exports"),
    ("gdp_per_capita_usd", "patent_applications_per_million", "GDP per capita vs patents per million"),
    ("research_spending_gdp_pct", "patent_applications_per_million", "R&D spending vs patents per million"),
    ("research_spending_gdp_pct", "scientific_publications_per_million", "R&D spending vs publications per million"),
    ("patent_applications_per_million", "exports_per_capita", "Patents per million vs exports per capita"),
    ("trade_openness_pct", "gdp_growth_pct", "Trade openness vs annual GDP growth"),
]

C = {
    "bg": "#080D18", "panel": "#111A2B", "panel2": "#172338",
    "cyan": "#42D9F5", "gold": "#F4C76B", "text": "#E8EEF8",
    "muted": "#91A0B8", "green": "#54D6A0", "red": "#FF7185",
}

# -------------------- Styling --------------------
st.markdown("""
<style>
@import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Manrope:wght@400;500;600;700;800&display=swap');
html, body, [class*="css"] { font-family: 'Manrope', sans-serif; }
.stApp { background: radial-gradient(ellipse at 15% 0%, #14253c 0%, transparent 42%), #080D18; color: #E8EEF8; }
section[data-testid="stSidebar"] { background: #0D1524; border-right: 1px solid #26344A; }
section[data-testid="stSidebar"] * { color: #E8EEF8; }
h1,h2,h3 { color:#E8EEF8 !important; font-weight:800 !important; }
p,label,span { color:#C5D0E0; }
.hero { padding:28px 30px; border:1px solid #293B54; border-radius:18px; background:linear-gradient(120deg,#14253B,#101A2B 65%,#152A3A); margin-bottom:22px; }
.kicker { color:#42D9F5; font-family:'DM Mono',monospace; font-size:11px; letter-spacing:3px; text-transform:uppercase; }
.hero-title { font-size:36px; font-weight:800; letter-spacing:-1.3px; color:white; margin:9px 0 4px; }
.hero-sub { color:#A7B7CE; font-size:14px; }
.metric-card { background:linear-gradient(145deg,#17253A,#101A2A); border:1px solid #293B54; border-radius:14px; padding:17px; min-height:112px; }
.metric-label { color:#91A0B8; font-size:10px; letter-spacing:1.4px; text-transform:uppercase; font-weight:700; }
.metric-value { color:white; font-size:27px; font-weight:800; margin-top:8px; }
.metric-note { color:#42D9F5; font-size:10px; margin-top:4px; }
.section-label { color:#42D9F5; font-family:'DM Mono',monospace; font-size:10px; letter-spacing:2px; margin-bottom:4px; }
div[data-testid="stMetric"] { background:#111A2B; border:1px solid #293B54; padding:13px; border-radius:12px; }
div[data-testid="stMetricValue"] { color:white; }
.stButton>button { background:#42D9F5; color:#07111D; border:0; border-radius:8px; font-weight:800; }
hr { border-color:#26374F !important; }
footer,#MainMenu { visibility:hidden; }
</style>
""", unsafe_allow_html=True)

# -------------------- API helpers --------------------
@st.cache_data(ttl=90, show_spinner=False)
def api_get(endpoint, params=None):
    try:
        r = requests.get(f"{API_URL}{endpoint}", params=params, timeout=45)
        r.raise_for_status()
        return r.json()
    except requests.RequestException as e:
        return {"_error": str(e)}
    except ValueError:
        return {"_error": "API returned invalid JSON."}

def records(data):
    if isinstance(data, list):
        return data
    if isinstance(data, dict):
        for k in ("data", "results", "records", "items"):
            if isinstance(data.get(k), list):
                return data[k]
        if data.get("_error"):
            return []
        return [data] if data else []
    return []

def fetch_series(indicator_id, start=START_YEAR, end=END_YEAR):
    raw = api_get("/api/timeseries", {
        "indicator_id": indicator_id,
        "start_year": int(start),
        "end_year": int(end),
    })
    if isinstance(raw, dict) and raw.get("_error"):
        return pd.DataFrame(), raw["_error"]
    df = pd.DataFrame(records(raw))
    if df.empty:
        return df, None
    required = {"year", "value"}
    if not required.issubset(df.columns):
        return pd.DataFrame(), f"Unexpected response schema for {indicator_id}: {list(df.columns)}"
    df["year"] = pd.to_numeric(df["year"], errors="coerce")
    df["value"] = pd.to_numeric(df["value"], errors="coerce")
    if "entity_id" not in df:
        df["entity_id"] = df.get("iso_alpha3", df.get("country_code", ""))
    if "country_name" not in df:
        df["country_name"] = df["entity_id"]
    if "quality_status" not in df:
        df["quality_status"] = "UNSPECIFIED"
    if "source_id" not in df:
        df["source_id"] = "Not supplied"
    df = df.dropna(subset=["year", "value"]).copy()
    df["year"] = df["year"].astype(int)
    return df, None

def valid_only(df):
    if df.empty:
        return df.copy()
    if "quality_status" in df.columns:
        return df[df["quality_status"].astype(str).str.upper().eq("VALID")].copy()
    return df.iloc[0:0].copy()

def label_country(code):
    return FOCUS_COUNTRIES.get(str(code), str(code))

def fmt(v):
    try:
        x = float(v)
        ax = abs(x)
        if ax >= 1e12: return f"{x/1e12:.2f}T"
        if ax >= 1e9: return f"{x/1e9:.2f}B"
        if ax >= 1e6: return f"{x/1e6:.2f}M"
        if ax >= 1e3: return f"{x:,.0f}"
        return f"{x:,.2f}"
    except (ValueError, TypeError):
        return "—"

def metric(label, value, note="LIVE API DATA"):
    st.markdown(
        f'<div class="metric-card"><div class="metric-label">{label}</div>'
        f'<div class="metric-value">{value}</div><div class="metric-note">{note}</div></div>',
        unsafe_allow_html=True,
    )

def heading(kicker, title, description=None):
    st.markdown(f'<div class="section-label">{kicker}</div>', unsafe_allow_html=True)
    st.subheader(title)
    if description:
        st.caption(description)

def style_fig(fig, height=420):
    fig.update_layout(
        height=height, paper_bgcolor="rgba(0,0,0,0)",
        plot_bgcolor="rgba(0,0,0,0)", font=dict(family="Manrope", color="#C5D0E0"),
        margin=dict(l=15, r=20, t=48, b=20),
        legend=dict(bgcolor="rgba(0,0,0,0)", orientation="h", y=-0.22),
        xaxis=dict(gridcolor="#25334A", zerolinecolor="#25334A"),
        yaxis=dict(gridcolor="#25334A", zerolinecolor="#25334A"),
    )
    return fig

def country_column(df):
    return "country_name" if "country_name" in df.columns else "entity_id"

def focus_filter(df):
    if df.empty:
        return df
    return df[df["entity_id"].astype(str).isin(FOCUS_COUNTRIES)].copy()

def indicator_options(category=None):
    ids = [k for k, v in INDICATORS.items() if category is None or v[1] == category]
    return ids

def indicator_label(i):
    return f"{INDICATORS[i][0]} · {i}"

def fetch_correlation_series(indicator_id):
    """Load a base indicator or calculate a derived measure from exact-year VALID inputs."""
    if indicator_id == "exports_per_capita":
        ex, e1 = fetch_series("merchandise_exports_usd")
        pop, e2 = fetch_series("population")
        if e1 or e2:
            return pd.DataFrame(), e1 or e2
        ex = valid_only(ex)[["entity_id", "country_name", "year", "value"]].rename(columns={"value": "exports"})
        pop = valid_only(pop)[["entity_id", "year", "value"]].rename(columns={"value": "population"})
        out = ex.merge(pop, on=["entity_id", "year"], how="inner")
        out = out[out["population"] > 0].copy()
        out["value"] = out["exports"] / out["population"]
        return out[["entity_id", "country_name", "year", "value"]], None
    if indicator_id == "trade_openness_pct":
        ex, e1 = fetch_series("merchandise_exports_usd")
        im, e2 = fetch_series("merchandise_imports_usd")
        gd, e3 = fetch_series("gdp_current_usd")
        if e1 or e2 or e3:
            return pd.DataFrame(), e1 or e2 or e3
        ex = valid_only(ex)[["entity_id", "country_name", "year", "value"]].rename(columns={"value": "exports"})
        im = valid_only(im)[["entity_id", "year", "value"]].rename(columns={"value": "imports"})
        gd = valid_only(gd)[["entity_id", "year", "value"]].rename(columns={"value": "gdp"})
        out = ex.merge(im, on=["entity_id", "year"], how="inner").merge(gd, on=["entity_id", "year"], how="inner")
        out = out[out["gdp"] > 0].copy()
        out["value"] = (out["exports"] + out["imports"]) / out["gdp"] * 100
        return out[["entity_id", "country_name", "year", "value"]], None
    return fetch_series(indicator_id)

# -------------------- Sidebar and hero --------------------
with st.sidebar:
    st.markdown('<div style="padding:10px 0 22px"><div style="font-size:29px;font-weight:800;color:white">CHRONOS<span style="color:#42D9F5">.</span></div><div style="font-size:10px;color:#91A0B8;letter-spacing:2px">GLOBAL INTELLIGENCE SYSTEM</div></div>', unsafe_allow_html=True)
    st.markdown("---")
    page = st.radio("NAVIGATION", [
        "Overview", "Economy", "International Trade",
        "Innovation", "Correlation Analysis", "Data Quality"
    ], label_visibility="visible")
    st.markdown("---")
    st.caption("HISTORICAL COVERAGE")
    st.markdown("**1990 — 2024**")
    st.caption("FOCUS ECONOMIES")
    st.markdown("**10 economies · Global rankings available**")
    st.markdown("---")
    st.caption("MSc Applied Data Science & AI")

st.markdown("""
<div class="hero">
  <div class="kicker">GLOBAL ECONOMIC · INDUSTRIAL · TECHNOLOGICAL</div>
  <div class="hero-title">CHRONOS INTELLIGENCE</div>
  <div class="hero-sub">Tracking the evolution of global leadership across economies, trade and innovation — 1990 to 2024.</div>
</div>
""", unsafe_allow_html=True)

# -------------------- Overview --------------------
if page == "Overview":
    heading("01 / SYSTEM OVERVIEW", "The global landscape",
            "A live view of the ten focus economies, backed by the CHRONOS observation API.")
    with st.spinner("Loading global GDP observations..."):
        gdp, err = fetch_series("gdp_current_usd")
    if err:
        st.error(f"Could not load GDP observations: {err}")
        gdpv = pd.DataFrame()
    else:
        gdpv = valid_only(gdp)
    countries_count = gdpv["entity_id"].nunique() if not gdpv.empty else 0
    obs_count = len(gdpv)
    latest_year = int(gdpv["year"].max()) if not gdpv.empty else None
    latest = gdpv[gdpv["year"].eq(latest_year)] if latest_year else pd.DataFrame()
    latest_focus = focus_filter(latest)
    cols = st.columns(4)
    with cols[0]: metric("Focus economies", "10", "PROJECT COMPARISON SET")
    with cols[1]: metric("Indicators", "12", "BACKEND CATALOGUE")
    with cols[2]: metric("Valid GDP observations", fmt(obs_count), "1990–2024 · API")
    with cols[3]: metric("Latest GDP year", latest_year or "—", "FROM RETURNED DATA")
    st.markdown("---")
    left, right = st.columns([1.2, 1])
    with left:
        heading("02 / ECONOMIC SCALE", "GDP leadership · focus economies")
        if not gdpv.empty:
            f = focus_filter(gdpv)
            fig = px.line(f, x="year", y="value", color="country_name",
                          color_discrete_sequence=px.colors.qualitative.Bold,
                          labels={"value": "Nominal GDP (USD)", "year": "Year", "country_name": "Economy"})
            st.plotly_chart(style_fig(fig, 430), use_container_width=True)
        else:
            st.info("No valid GDP observations available.")
    with right:
        heading("03 / LATEST POSITION", "Focus economies · latest available year")
        if not latest_focus.empty:
            latest_focus = latest_focus.sort_values("value", ascending=False)
            fig = px.bar(latest_focus, x="value", y="country_name", orientation="h",
                         text=latest_focus["value"].map(fmt),
                         labels={"value": "Nominal GDP (USD)", "country_name": "Economy"})
            fig.update_traces(marker_color=C["cyan"], textposition="outside", cliponaxis=False)
            fig.update_layout(yaxis={"categoryorder": "total ascending"})
            st.plotly_chart(style_fig(fig, 430), use_container_width=True)
        else:
            st.info("No latest-year focus-country records returned.")
    st.markdown("---")
    heading("04 / HISTORICAL SHIFT", "Animated leadership race",
            "Choose any of the 12 backend indicators. Only VALID observations are included.")
    race_id = st.selectbox("Race indicator", list(INDICATORS), format_func=indicator_label, key="overview_race")
    race_top = st.slider("Countries shown", 5, 20, 10, key="overview_top")
    race_df, race_err = fetch_series(race_id)
    race_df = valid_only(race_df)
    if race_err:
        st.warning(race_err)
    elif not race_df.empty:
        race_df = race_df.sort_values(["year", "value"], ascending=[True, False])
        race_df["country_name"] = race_df["country_name"].astype(str)
        race_df["rank"] = race_df.groupby("year")["value"].rank(method="first", ascending=False)
        race_df = race_df[race_df["rank"] <= race_top]
        race_df["year_frame"] = race_df["year"].astype(str)
        fig = px.bar(
            race_df, x="value", y="country_name", color="country_name",
            animation_frame="year_frame", animation_group="entity_id",
            orientation="h", range_x=[0, float(race_df["value"].max()) * 1.18],
            category_orders={"country_name": race_df.sort_values("value")["country_name"].unique().tolist()},
            labels={"value": INDICATORS[race_id][2], "country_name": "Economy", "year_frame": "Year"},
        )
        fig.update_layout(showlegend=False, yaxis={"categoryorder": "total ascending"})
        st.plotly_chart(style_fig(fig, 570), use_container_width=True)
    else:
        st.info("No valid observations returned for this indicator.")

# -------------------- Economy --------------------
elif page == "Economy":
    heading("02 / ECONOMIC INTELLIGENCE", "Economy",
            "Compare scale, prosperity and growth across the ten focus economies.")
    econ_ids = ["gdp_current_usd", "gdp_constant_2020_usd", "gdp_per_capita_usd",
                "gdp_per_capita_constant_2020_usd", "gdp_growth_pct"]
    chosen = st.selectbox("Economic indicator", econ_ids, format_func=indicator_label)
    years = st.slider("Historical period", START_YEAR, END_YEAR, (START_YEAR, END_YEAR), key="econ_years")
    df, err = fetch_series(chosen, *years)
    if err: st.error(err)
    else:
        df = valid_only(focus_filter(df))
        if df.empty: st.warning("No VALID observations for this selection.")
        else:
            c1, c2, c3 = st.columns(3)
            with c1: metric("Countries represented", df["entity_id"].nunique())
            with c2: metric("Valid observations", fmt(len(df)))
            with c3: metric("Latest year", int(df["year"].max()))
            fig = px.line(df, x="year", y="value", color="country_name", markers=False,
                          labels={"value": INDICATORS[chosen][2], "year": "Year", "country_name": "Economy"})
            st.plotly_chart(style_fig(fig, 470), use_container_width=True)
            selected_year = st.select_slider("Snapshot year", options=sorted(df["year"].unique()))
            snap = df[df["year"].eq(selected_year)].sort_values("value", ascending=False)
            fig2 = px.bar(snap, x="country_name", y="value", color="country_name",
                          labels={"value": INDICATORS[chosen][2], "country_name": "Economy"})
            fig2.update_layout(showlegend=False)
            st.plotly_chart(style_fig(fig2, 360), use_container_width=True)
            with st.expander("Inspect underlying observations"):
                st.dataframe(df.sort_values(["year", "value"], ascending=[True, False]),
                             use_container_width=True, hide_index=True)

# -------------------- International Trade --------------------
elif page == "International Trade":
    heading("03 / TRADE INTELLIGENCE", "International trade",
            "Merchandise trade flows and derived trade measures. Derived values are calculated only where exact-year inputs exist.")
    a, b = st.columns(2)
    with a: start, end = st.slider("Historical period", START_YEAR, END_YEAR, (START_YEAR, END_YEAR), key="trade_years")
    with b: measure = st.selectbox("Trade view", ["Exports and imports", "Trade balance", "Trade openness", "Exports per capita"])
    with st.spinner("Loading trade observations..."):
        exports, e1 = fetch_series("merchandise_exports_usd", start, end)
        imports, e2 = fetch_series("merchandise_imports_usd", start, end)
        gdp, e3 = fetch_series("gdp_current_usd", start, end)
        pop, e4 = fetch_series("population", start, end)
    if any([e1, e2, e3, e4]):
        st.error("One or more trade inputs could not be loaded: " + "; ".join(x for x in [e1,e2,e3,e4] if x))
    else:
        ex = valid_only(exports)[["entity_id","country_name","year","value"]].rename(columns={"value":"exports"})
        im = valid_only(imports)[["entity_id","year","value"]].rename(columns={"value":"imports"})
        gd = valid_only(gdp)[["entity_id","year","value"]].rename(columns={"value":"gdp"})
        po = valid_only(pop)[["entity_id","year","value"]].rename(columns={"value":"population"})
        df = ex.merge(im, on=["entity_id","year"], how="inner").merge(gd, on=["entity_id","year"], how="left").merge(po, on=["entity_id","year"], how="left")
        df = focus_filter(df)
        df["trade_balance"] = df["exports"] - df["imports"]
        df["trade_openness_pct"] = np.where(df["gdp"] > 0, (df["exports"] + df["imports"]) / df["gdp"] * 100, np.nan)
        df["exports_per_capita"] = np.where(df["population"] > 0, df["exports"] / df["population"], np.nan)
        if measure == "Exports and imports":
            long = df.melt(id_vars=["entity_id","country_name","year"], value_vars=["exports","imports"], var_name="flow", value_name="value")
            fig = px.line(long, x="year", y="value", color="country_name", line_dash="flow",
                          labels={"value":"USD","year":"Year","country_name":"Economy","flow":"Flow"})
            st.plotly_chart(style_fig(fig, 470), use_container_width=True)
        else:
            col = {"Trade balance":"trade_balance","Trade openness":"trade_openness_pct","Exports per capita":"exports_per_capita"}[measure]
            chart = df.dropna(subset=[col])
            fig = px.line(chart, x="year", y=col, color="country_name",
                          labels={col:measure,"year":"Year","country_name":"Economy"})
            st.plotly_chart(style_fig(fig, 470), use_container_width=True)
        st.caption("Trade balance = exports − imports. Trade openness = (exports + imports) / GDP × 100. Exports per capita = exports / population. Inputs are exact-year matched.")
        with st.expander("Inspect derived trade dataset"):
            st.dataframe(df, use_container_width=True, hide_index=True)

# -------------------- Innovation --------------------
elif page == "Innovation":
    heading("04 / INNOVATION INTELLIGENCE", "Innovation",
            "Compare patent activity, research investment and scientific output.")
    innovation_ids = ["patent_applications", "patent_applications_per_million",
                      "research_spending_gdp_pct", "scientific_publications_per_million"]
    chosen = st.selectbox("Innovation indicator", innovation_ids, format_func=indicator_label)
    years = st.slider("Historical period", START_YEAR, END_YEAR, (START_YEAR, END_YEAR), key="innovation_years")
    df, err = fetch_series(chosen, *years)
    if err: st.error(err)
    else:
        df = valid_only(focus_filter(df))
        if df.empty: st.warning("No VALID innovation observations for this selection.")
        else:
            fig = px.line(df, x="year", y="value", color="country_name",
                          labels={"value":INDICATORS[chosen][2],"year":"Year","country_name":"Economy"})
            st.plotly_chart(style_fig(fig, 470), use_container_width=True)
            snap_year = st.select_slider("Snapshot year", options=sorted(df["year"].unique()), key="innovation_snap")
            snap = df[df["year"].eq(snap_year)].sort_values("value", ascending=False)
            fig2 = px.bar(snap, x="country_name", y="value", color="country_name",
                          labels={"value":INDICATORS[chosen][2],"country_name":"Economy"})
            fig2.update_layout(showlegend=False)
            st.plotly_chart(style_fig(fig2, 360), use_container_width=True)
            with st.expander("Inspect observations"):
                st.dataframe(df, use_container_width=True, hide_index=True)

# -------------------- Correlation Analysis --------------------
elif page == "Correlation Analysis":
    heading("05 / RELATIONSHIP INTELLIGENCE", "Correlation analysis",
            "Pearson and Spearman correlations use exact entity-year matches and VALID observations only. Correlation does not establish causation.")
    pair_labels = [p[2] for p in PAIRS]
    selected_pair = st.selectbox("Relationship", range(len(PAIRS)), format_func=lambda i: pair_labels[i])
    x_id, y_id, pair_name = PAIRS[selected_pair]
    with st.spinner("Matching observations by country and year..."):
        xdf, xe = fetch_correlation_series(x_id)
        ydf, ye = fetch_correlation_series(y_id)
    if xe or ye:
        st.error("Unable to load correlation inputs: " + "; ".join(x for x in [xe,ye] if x))
    else:
        if x_id not in ("exports_per_capita", "trade_openness_pct"):
            xdf = valid_only(xdf)
        if y_id not in ("exports_per_capita", "trade_openness_pct"):
            ydf = valid_only(ydf)
        xdf = xdf[["entity_id","country_name","year","value"]].rename(columns={"value":"x"})
        ydf = ydf[["entity_id","year","value"]].rename(columns={"value":"y"})
        matched = xdf.merge(ydf, on=["entity_id","year"], how="inner")
        matched = matched.replace([np.inf,-np.inf], np.nan).dropna(subset=["x","y"])
        matched = matched[(matched["x"].notna()) & (matched["y"].notna())]
        n = len(matched)
        pearson = matched["x"].corr(matched["y"], method="pearson") if n >= 2 else np.nan
        spearman = matched["x"].corr(matched["y"], method="spearman") if n >= 2 else np.nan
        m1,m2,m3 = st.columns(3)
        with m1: metric("Pearson r", f"{pearson:.3f}" if pd.notna(pearson) else "N/A")
        with m2: metric("Spearman ρ", f"{spearman:.3f}" if pd.notna(spearman) else "N/A")
        with m3: metric("Matched observations (N)", fmt(n), "EXACT COUNTRY-YEAR PAIRS")
        if n >= 2:
            fig = px.scatter(matched, x="x", y="y", color="country_name",
                             hover_data=["year","entity_id"],
                             trendline="ols" if n >= 3 else None,
                             labels={"x":INDICATORS[x_id][0] + " (" + INDICATORS[x_id][2] + ")",
                                     "y":INDICATORS[y_id][0] + " (" + INDICATORS[y_id][2] + ")",
                                     "country_name":"Economy"})
            st.plotly_chart(style_fig(fig, 500), use_container_width=True)
            st.caption("Each point represents one country-year with both indicators marked VALID. The fitted line is descriptive, not causal.")
            with st.expander("Inspect matched observations"):
                st.dataframe(matched, use_container_width=True, hide_index=True)
        else:
            st.warning("Not enough exact matched observations to calculate a correlation.")

    st.markdown("---")
    heading("06 / CORRELATION MATRIX", "Dynamic Pearson heatmap",
            "Calculated from the current API observations using exact entity-year matches.")
    with st.spinner("Calculating indicator relationships..."):
        ids = list(INDICATORS)
        frames = {}
        errors = []
        for iid in ids:
            d, e = fetch_series(iid)
            if e: errors.append(f"{iid}: {e}")
            else:
                d = valid_only(d)[["entity_id","year","value"]].rename(columns={"value":iid})
                frames[iid] = d
    if errors:
        st.warning("Some indicators could not be loaded; heatmap uses available indicators. " + " | ".join(errors))
    if len(frames) >= 2:
        wide = None
        for iid, d in frames.items():
            wide = d if wide is None else wide.merge(d, on=["entity_id","year"], how="outer")
        corr = wide[ids].corr(method="pearson", min_periods=2)
        fig = px.imshow(corr, text_auto=".2f", aspect="auto", color_continuous_scale="RdBu",
                        zmin=-1, zmax=1, origin="lower")
        fig.update_layout(height=650, paper_bgcolor="rgba(0,0,0,0)", font_color="#C5D0E0")
        st.plotly_chart(fig, use_container_width=True)
    else:
        st.info("At least two indicators with valid observations are needed for the heatmap.")

# -------------------- Data Quality --------------------
elif page == "Data Quality":
    heading("06 / DATA GOVERNANCE", "Data quality & provenance",
            "Coverage and validity are computed from the current API responses. No missing observations are replaced with zero.")
    with st.spinner("Auditing all 12 indicators..."):
        quality_rows = []
        for iid, (name, category, unit) in INDICATORS.items():
            df, err = fetch_series(iid)
            if err:
                quality_rows.append({"indicator_id":iid,"indicator":name,"category":category,"unit":unit,
                                     "records_returned":0,"valid":0,"non_valid":0,"countries":0,
                                     "first_year":None,"last_year":None,"sources":"—","status":"API ERROR"})
                continue
            total = len(df)
            if "quality_status" in df:
                valid_count = int(df["quality_status"].astype(str).str.upper().eq("VALID").sum())
            else:
                valid_count = 0
            nonvalid = total - valid_count
            quality_rows.append({
                "indicator_id":iid,"indicator":name,"category":category,"unit":unit,
                "records_returned":total,"valid":valid_count,"non_valid":nonvalid,
                "countries":int(df["entity_id"].nunique()) if not df.empty else 0,
                "first_year":int(df["year"].min()) if not df.empty and "year" in df else None,
                "last_year":int(df["year"].max()) if not df.empty and "year" in df else None,
                "sources":", ".join(sorted(df["source_id"].dropna().astype(str).unique())) if not df.empty and "source_id" in df else "Not supplied",
                "status":"OK" if total else "NO DATA",
            })
    qdf = pd.DataFrame(quality_rows)
    total_records = int(qdf["records_returned"].sum())
    total_valid = int(qdf["valid"].sum())
    total_invalid = int(qdf["non_valid"].sum())
    a,b,c = st.columns(3)
    with a: metric("Records returned", fmt(total_records))
    with b: metric("VALID observations", fmt(total_valid))
    with c: metric("Non-VALID observations", fmt(total_invalid), "EXCLUDED FROM ANALYSIS")
    st.markdown("---")
    fig = px.bar(qdf, x="indicator", y=["valid","non_valid"], barmode="stack",
                 labels={"value":"Records","indicator":"Indicator","variable":"Quality status"},
                 color_discrete_map={"valid":C["green"],"non_valid":C["red"]})
    st.plotly_chart(style_fig(fig, 430), use_container_width=True)
    st.subheader("Indicator coverage and source provenance")
    st.dataframe(qdf, use_container_width=True, hide_index=True)
    st.caption("Ranking eligibility is not inferred from the presence of a value. This audit reports observation validity and coverage; consult the ranking endpoint for published ranking positions.")
    csv = qdf.to_csv(index=False).encode("utf-8")
    st.download_button("DOWNLOAD QUALITY AUDIT CSV", csv, "chronos_data_quality.csv", "text/csv")

# -------------------- Footer --------------------
st.markdown("---")
st.markdown("""
<div style="text-align:center;padding:12px 0 4px">
    st.markdown('<div style="font-size:11px;letter-spacing:3px;color:#42D9F5">CHRONOS · GLOBAL INTELLIGENCE SYSTEM</div>', unsafe_allow_html=True)
<div style="font-size:10px;color:#71819A;margin-top:7px">THE EVOLUTION OF GLOBAL ECONOMIC, INDUSTRIAL AND TECHNOLOGICAL LEADERSHIP<br>1990 — 2024</div>
</div>
""", unsafe_allow_html=True)

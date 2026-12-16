import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://100.78.95.124:8000";

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
  headers: {
    Accept: "application/json",
  },
});

export const getHealth = () => api.get("/api/health");
export const getOverview = () => api.get("/api/overview");
export const getIndicators = () => api.get("/api/indicators");
export const getCountries = () => api.get("/api/countries");

export const getTimeseries = (indicatorId, options = {}) =>
  api.get("/api/timeseries", {
    params: {
      indicator_id: indicatorId,
      start_year: options.startYear ?? 1990,
      end_year: options.endYear ?? 2024,
      ...(options.countries?.length
        ? { countries: options.countries }
        : {}),
    },
    paramsSerializer: {
      indexes: null,
    },
  });

export const getRankings = (indicatorId, year = 2024) =>
  api.get("/api/rankings", {
    params: { indicator_id: indicatorId, year },
  });

export default api;

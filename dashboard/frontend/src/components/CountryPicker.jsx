import { useMemo, useState } from "react";
import { Search, Check, X } from "lucide-react";

export default function CountryPicker({ countries, selected, onChange }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return countries.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.code.toLowerCase().includes(q)
    );
  }, [countries, query]);

  const selectedSet = new Set(selected);

  function toggle(code) {
    onChange(
      selectedSet.has(code)
        ? selected.filter(x => x !== code)
        : [...selected, code]
    );
  }

  return (
    <div style={{
      width: "min(100%, 390px)",
      background: "#0b1422",
      border: "1px solid rgba(148,170,200,.22)",
      borderRadius: 9,
      padding: 12,
      color: "#e8edf5",
    }}>
      <div style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 10,
      }}>
        <span style={{ fontSize: 11, color: "#9aabc0" }}>
          COUNTRIES SELECTED
        </span>
        <span style={{ fontSize: 12, color: "#38d9e8", fontWeight: 700 }}>
          {selected.length} / {countries.length}
        </span>
      </div>

      <div style={{
        display: "flex",
        gap: 8,
        marginBottom: 10,
      }}>
        <button
          type="button"
          onClick={() => onChange(countries.map(c => c.code))}
          style={actionStyle}
        >
          <Check size={12} /> Select all
        </button>
        <button
          type="button"
          onClick={() => onChange([])}
          style={actionStyle}
        >
          <X size={12} /> Clear all
        </button>
      </div>

      <div style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        background: "#101c2c",
        border: "1px solid rgba(148,170,200,.2)",
        borderRadius: 6,
        padding: "8px 10px",
      }}>
        <Search size={15} color="#8295ad" />
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search countries..."
          style={{
            background: "transparent",
            border: 0,
            outline: 0,
            color: "#e8edf5",
            width: "100%",
            fontSize: 12,
          }}
        />
      </div>

      <div style={{
        maxHeight: 220,
        overflowY: "auto",
        display: "grid",
        gap: 2,
        marginTop: 9,
      }}>
        {filtered.map(country => (
          <label
            key={country.code}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 9,
              padding: "7px 6px",
              borderRadius: 5,
              cursor: "pointer",
              fontSize: 12,
              background: selectedSet.has(country.code)
                ? "rgba(56,217,232,.07)"
                : "transparent",
            }}
          >
            <input
              type="checkbox"
              checked={selectedSet.has(country.code)}
              onChange={() => toggle(country.code)}
              style={{ accentColor: "#38d9e8" }}
            />
            <span style={{ flex: 1 }}>{country.name}</span>
            <span style={{ color: "#70849d", fontSize: 10 }}>
              {country.code}
            </span>
          </label>
        ))}
        {filtered.length === 0 && (
          <div style={{
            padding: 14,
            color: "#8295ad",
            fontSize: 12,
            textAlign: "center",
          }}>
            No countries found.
          </div>
        )}
      </div>
    </div>
  );
}

const actionStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 5,
  flex: 1,
  background: "#17263a",
  border: "1px solid rgba(148,170,200,.18)",
  borderRadius: 5,
  color: "#b9c9dc",
  padding: "7px 5px",
  fontSize: 10,
  cursor: "pointer",
};

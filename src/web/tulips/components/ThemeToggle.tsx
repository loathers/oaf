import { useState } from "react";

// index.html reads the same key before first paint to avoid a flash
const STORAGE_KEY = "tulips-theme";

const THEMES = ["light", "dark", "system"] as const;
type Theme = (typeof THEMES)[number];

function readTheme(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === "light" || stored === "dark" ? stored : "system";
}

function applyTheme(theme: Theme) {
  if (theme === "system") {
    localStorage.removeItem(STORAGE_KEY);
    delete document.documentElement.dataset.theme;
    return;
  }
  localStorage.setItem(STORAGE_KEY, theme);
  document.documentElement.dataset.theme = theme;
}

export default function ThemeToggle() {
  const [theme, setTheme] = useState(readTheme);

  return (
    <fieldset className="theme-toggle" aria-label="Colour theme">
      {THEMES.map((t) => (
        <button
          type="button"
          key={t}
          className={`toggle-btn ${t === theme ? "active" : ""}`}
          aria-pressed={t === theme}
          onClick={() => {
            applyTheme(t);
            setTheme(t);
          }}
        >
          {t[0].toUpperCase() + t.slice(1)}
        </button>
      ))}
    </fieldset>
  );
}

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** 4000 → "4", 3700 → "3.7", 810 → "0.81" */
export const target = (ms) => String(Number((ms / 1000).toFixed(2)));

export const seconds = (ms, digits = 2) => (ms / 1000).toFixed(digits);

const COLORS = ["#4fc3ff", "#3dffa2", "#ffc94d", "#ff8a5c", "#c1ff4f", "#5c8bff", "#2dd4bf", "#ff6b6b"];
export const colorFor = (id) => {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
};
export const initial = (name) => [...name][0]?.toUpperCase() ?? "?";

const KEY = "juego-familia:session";
export const sessionStore = {
  load() {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? "null");
    } catch {
      return null;
    }
  },
  save(s) {
    localStorage.setItem(KEY, JSON.stringify(s));
  },
  clear() {
    localStorage.removeItem(KEY);
  },
};

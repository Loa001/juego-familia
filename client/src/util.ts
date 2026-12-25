/** 4000 → "4", 3700 → "3.7", 810 → "0.81" */
export const target = (ms: number) => String(Number((ms / 1000).toFixed(2)));
export const seconds = (ms: number, digits = 2) => (ms / 1000).toFixed(digits);

const COLORS = ["#4fc3ff", "#3dffa2", "#ffc94d", "#ff8a5c", "#c1ff4f", "#5c8bff", "#2dd4bf", "#ff6b6b"];
export const colorFor = (id: string) => {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length]!;
};
export const initial = (name: string) => [...name][0]?.toUpperCase() ?? "?";

export interface Session {
  code: string;
  playerId?: string;
  token?: string;
  name: string;
}

const KEY = "juego-familia:session";
export const sessionStore = {
  load(): Session | null {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? "null");
    } catch {
      return null;
    }
  },
  save(s: Session) {
    localStorage.setItem(KEY, JSON.stringify(s));
  },
  clear() {
    localStorage.removeItem(KEY);
  },
};

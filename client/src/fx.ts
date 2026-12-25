import { useEffect, useState } from "react";

/** Efectos visuales efímeros (emojis flotantes y confeti). Un bus simple evita re-renderizar la app. */
export interface FxItem {
  id: number;
  kind: "emoji" | "confetti";
  char: string;
  left: number;
  delay: number;
  rot: number;
}

let nextId = 1;
const listeners = new Set<(item: FxItem) => void>();
const emit = (item: Omit<FxItem, "id">) => listeners.forEach((l) => l({ id: nextId++, ...item }));

export const fx = {
  emoji(char: string) {
    emit({ kind: "emoji", char, left: 8 + Math.random() * 80, delay: 0, rot: Math.random() * 60 - 30 });
  },
  confetti(n: number) {
    const pieces = ["🎉", "✨", "🎊", "⭐", "💚"];
    for (let i = 0; i < n; i++)
      emit({ kind: "confetti", char: pieces[i % pieces.length]!, left: Math.random() * 100, delay: Math.random() * 0.8, rot: Math.random() * 720 - 360 });
  },
};

export function useFx(): FxItem[] {
  const [items, setItems] = useState<FxItem[]>([]);
  useEffect(() => {
    const on = (item: FxItem) => {
      setItems((cur) => [...cur, item]);
      setTimeout(() => setItems((cur) => cur.filter((i) => i.id !== item.id)), 3800);
    };
    listeners.add(on);
    return () => void listeners.delete(on);
  }, []);
  return items;
}

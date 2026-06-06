const PALETTE = [
  "#2dd4bf",
  "#60a5fa",
  "#f97316",
  "#f43f5e",
  "#a78bfa",
  "#22c55e",
  "#facc15",
  "#38bdf8",
  "#fb7185",
  "#34d399",
  "#c084fc",
  "#f59e0b"
];

export function colorForKey(key: string): string {
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) >>> 0;
  }

  return PALETTE[hash % PALETTE.length];
}

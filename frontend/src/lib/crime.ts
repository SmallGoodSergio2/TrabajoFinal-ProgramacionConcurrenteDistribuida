/** Acorta nombres largos de modalidad SIDPOL para UI. */
export function shortCrime(name: string): string {
  const n = (name || "").trim();
  if (!n) return "—";
  const map: Record<string, string> = {
    "Violencia contra la mujer e integrantes": "Violencia familiar",
    "Violencia contra la mujer e integrantes del grupo familiar": "Violencia familiar",
  };
  if (map[n]) return map[n];
  if (n.length <= 28) return n;
  return n.slice(0, 26) + "…";
}

export function formatShare(p: number): string {
  return `${(p * 100).toFixed(1)}%`;
}

export function rankShares(
  shares: Record<string, number> | undefined,
  n = 3,
): Array<{ name: string; share: number }> {
  if (!shares) return [];
  return Object.entries(shares)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([name, share]) => ({ name, share }));
}

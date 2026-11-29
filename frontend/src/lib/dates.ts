/** Primer mes estrictamente futuro respecto a `from` (mes siguiente). */
export function nextFutureMonth(from: Date = new Date()): { anio: number; mes: number } {
  const d = new Date(from.getFullYear(), from.getMonth() + 1, 1);
  return { anio: d.getFullYear(), mes: d.getMonth() + 1 };
}

export function isPastMonth(anio: number, mes: number, from: Date = new Date()): boolean {
  const cur = from.getFullYear() * 12 + (from.getMonth() + 1);
  const t = anio * 12 + mes;
  return t <= cur;
}

/** Asegura anio/mes en el futuro; si viene del pasado, salta al mes siguiente. */
export function ensureFuture(anio: number, mes: number, from: Date = new Date()): {
  anio: number;
  mes: number;
} {
  if (!isPastMonth(anio, mes, from)) return { anio, mes };
  return nextFutureMonth(from);
}

export function monthLabel(anio: number, mes: number): string {
  const names = [
    "ene", "feb", "mar", "abr", "may", "jun",
    "jul", "ago", "sep", "oct", "nov", "dic",
  ];
  return `${names[Math.max(0, Math.min(11, mes - 1))]}/${anio}`;
}

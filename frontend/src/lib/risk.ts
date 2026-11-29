import type { District } from "@/lib/api";
import type { DistrictProps } from "@/lib/geo";

export type RiskLevel = "bajo" | "moderado" | "alto" | "critico";

export type RiskAlert = {
  id: string;
  level: RiskLevel;
  title: string;
  body: string;
  ubigeo?: number;
};

type Ring = number[][];

/** Factor horario típico de incidencia urbana en Lima (pico noche / tarde-noche). */
export function hourFactor(hour: number): number {
  if (hour >= 22 || hour < 5) return 1.4;
  if (hour >= 19) return 1.28;
  if (hour >= 17) return 1.15;
  if (hour >= 12 && hour < 15) return 1.05;
  if (hour >= 5 && hour < 9) return 0.82;
  return 0.95;
}

export function hourWindowLabel(hour: number): string {
  if (hour >= 22 || hour < 5) return "madrugada / noche profunda";
  if (hour >= 19) return "noche (19:00–22:00)";
  if (hour >= 17) return "atardecer operativo";
  if (hour >= 12 && hour < 15) return "mediodía";
  if (hour >= 5 && hour < 9) return "mañana temprana";
  return "franja diurna";
}

export function riskScore(total: number, max: number, hour: number): number {
  const base = Math.pow(Math.max(0, total) / Math.max(1, max), 0.65);
  return Math.min(1, base * hourFactor(hour));
}

export function levelFromScore(s: number): RiskLevel {
  if (s >= 0.72) return "critico";
  if (s >= 0.48) return "alto";
  if (s >= 0.28) return "moderado";
  return "bajo";
}

export function levelLabel(level: RiskLevel): string {
  switch (level) {
    case "critico":
      return "crítico";
    case "alto":
      return "alto";
    case "moderado":
      return "moderado";
    default:
      return "bajo";
  }
}

export type RiskReading = {
  score: number;
  level: RiskLevel;
  label: string;
  percent: number;
  hourFactor: number;
  window: string;
  nombre: string;
  ubigeo: number;
  avgMonthly: number;
};

/** Lectura de riesgo para un distrito en la hora actual (0–1). */
export function evaluateRisk(
  total: number,
  max: number,
  hour: number,
  meta: { ubigeo: number; nombre: string; avgMonthly: number },
): RiskReading {
  const score = riskScore(total, max, hour);
  const level = levelFromScore(score);
  return {
    score,
    level,
    label: levelLabel(level),
    percent: Math.round(score * 100),
    hourFactor: hourFactor(hour),
    window: hourWindowLabel(hour),
    nombre: meta.nombre,
    ubigeo: meta.ubigeo,
    avgMonthly: meta.avgMonthly,
  };
}

function ringCentroid(ring: Ring): [number, number] {
  let x = 0;
  let y = 0;
  let n = 0;
  for (const p of ring) {
    x += p[0];
    y += p[1];
    n++;
  }
  return n ? [x / n, y / n] : [0, 0];
}

export function districtCentroids(
  geojson: GeoJSON.FeatureCollection,
): Map<number, { lng: number; lat: number; nombre: string }> {
  const out = new Map<number, { lng: number; lat: number; nombre: string }>();
  for (const ft of geojson.features) {
    const props = ft.properties as DistrictProps | null;
    if (!props?.ubigeo || !ft.geometry) continue;
    let c: [number, number] | null = null;
    if (ft.geometry.type === "Polygon") {
      c = ringCentroid(ft.geometry.coordinates[0] as Ring);
    } else if (ft.geometry.type === "MultiPolygon") {
      c = ringCentroid(ft.geometry.coordinates[0][0] as Ring);
    }
    if (c) out.set(props.ubigeo, { lng: c[0], lat: c[1], nombre: props.nombre });
  }
  return out;
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Genera avisos de zona actual + vecinos con riesgo elevado a la hora actual. */
export function buildRiskAlerts(opts: {
  districts: District[];
  hereUbigeo: number | null;
  hereName: string | null;
  hereLat: number | null;
  hereLng: number | null;
  centroids: Map<number, { lng: number; lat: number; nombre: string }>;
  now?: Date;
}): RiskAlert[] {
  const now = opts.now ?? new Date();
  const hour = now.getHours();
  const max = Math.max(1, ...opts.districts.map((d) => d.total || 0));
  const byU = new Map(opts.districts.map((d) => [d.ubigeo, d]));
  const alerts: RiskAlert[] = [];
  const window = hourWindowLabel(hour);

  if (opts.hereUbigeo != null) {
    const d = byU.get(opts.hereUbigeo);
    if (d) {
      const score = riskScore(d.total, max, hour);
      const level = levelFromScore(score);
      if (level === "alto" || level === "critico") {
        alerts.push({
          id: `here-${opts.hereUbigeo}-${hour}`,
          level,
          title: `Zona de riesgo ${levelLabel(level)}`,
          body: `Estás en ${opts.hereName || d.distrito}. En ${window} este distrito concentra volumen histórico elevado (prom. ${d.avg_monthly.toFixed(0)} denuncias/mes)${d.top_class ? `. Modalidad más frecuente: ${d.top_class} (${((d.top_share || 0) * 100).toFixed(0)}%)` : ""}. Mantén precaución y reporta novedades.`,
          ubigeo: opts.hereUbigeo,
        });
      } else if (level === "moderado" && hourFactor(hour) >= 1.15) {
        alerts.push({
          id: `here-mod-${opts.hereUbigeo}-${hour}`,
          level: "moderado",
          title: "Franja horaria sensible",
          body: `${opts.hereName || d.distrito} · ${window}. La incidencia suele subir en esta franja; revisa unidades cercanas.`,
          ubigeo: opts.hereUbigeo,
        });
      }
    }
  }

  if (opts.hereLat != null && opts.hereLng != null) {
    const origin = { lat: opts.hereLat, lng: opts.hereLng };
    const nearby: Array<{
      ubigeo: number;
      nombre: string;
      km: number;
      level: RiskLevel;
      score: number;
    }> = [];

    for (const [ubigeo, c] of opts.centroids) {
      if (ubigeo === opts.hereUbigeo) continue;
      const km = haversineKm(origin, c);
      if (km > 4.5) continue;
      const d = byU.get(ubigeo);
      if (!d) continue;
      const score = riskScore(d.total, max, hour);
      const level = levelFromScore(score);
      if (level === "alto" || level === "critico") {
        nearby.push({ ubigeo, nombre: c.nombre, km, level, score });
      }
    }

    nearby
      .sort((a, b) => b.score - a.score || a.km - b.km)
      .slice(0, 2)
      .forEach((n) => {
        alerts.push({
          id: `near-${n.ubigeo}-${hour}`,
          level: n.level,
          title: `Zona próxima · riesgo ${levelLabel(n.level)}`,
          body: `${n.nombre} a ~${n.km.toFixed(1)} km. Tendencia elevada en ${window}. Evita tránsito innecesario o coordina con la unidad de cobertura.`,
          ubigeo: n.ubigeo,
        });
      });
  }

  // Si no hay GPS, aviso general de franja pico sobre el distrito más caliente
  if (!opts.hereUbigeo && hourFactor(hour) >= 1.2) {
    const top = [...opts.districts].sort((a, b) => b.total - a.total)[0];
    if (top) {
      alerts.push({
        id: `peak-${hour}`,
        level: "moderado",
        title: "Franja de mayor incidencia",
        body: `Ahora es ${window}. Distritos con más carga histórica (p. ej. ${top.distrito}) suelen concentrar novedades. Activa GPS para alertas locales.`,
        ubigeo: top.ubigeo,
      });
    }
  }

  return alerts;
}

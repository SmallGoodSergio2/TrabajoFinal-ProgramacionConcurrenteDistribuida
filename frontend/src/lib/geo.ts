export type DistrictProps = {
  ubigeo: number;
  nombre: string;
  provincia: string;
  departamento: string;
};

type Ring = number[][];

function pointInRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function locateDistrict(
  lat: number,
  lng: number,
  geojson: GeoJSON.FeatureCollection,
): DistrictProps | null {
  for (const ft of geojson.features) {
    const g = ft.geometry;
    if (!g) continue;
    let hit = false;
    if (g.type === "Polygon") hit = pointInRing(lng, lat, g.coordinates[0] as Ring);
    if (g.type === "MultiPolygon") {
      hit = g.coordinates.some((poly) => pointInRing(lng, lat, poly[0] as Ring));
    }
    if (hit) return ft.properties as DistrictProps;
  }
  return null;
}

/** Escala táctica verde → dorado (volumen histórico). */
export function heatColor(total: number, max: number): string {
  if (!max) return "#1a4d3c";
  const t = Math.min(1, Math.pow(total / max, 0.65));
  const r = Math.round(14 + t * 197);
  const g = Math.round(68 + t * 107);
  const b = Math.round(55 - t * 1);
  return `rgb(${r},${g},${b})`;
}

/** Tinte suave para estado normal (las calles deben seguir legibles). */
export function heatColorDim(total: number, max: number): string {
  if (!max) return "rgba(30, 90, 70, 0.35)";
  const t = Math.min(1, Math.pow(total / max, 0.65));
  const r = Math.round(18 + t * 90);
  const g = Math.round(55 + t * 70);
  const b = Math.round(45 + t * 25);
  return `rgba(${r},${g},${b},0.55)`;
}

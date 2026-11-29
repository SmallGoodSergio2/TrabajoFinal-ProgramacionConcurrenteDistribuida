"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import type { DistrictProps } from "@/lib/geo";
import {
  buildRiskAlerts,
  districtCentroids,
  type RiskAlert,
  type RiskLevel,
} from "@/lib/risk";

type Here = {
  lat: number;
  lng: number;
  accuracy: number;
  district: DistrictProps | null;
} | null;

type Props = {
  here: Here;
};

function iconFor(level: RiskLevel): string {
  if (level === "critico") return "!";
  if (level === "alto") return "▲";
  return "·";
}

export function RiskAlerts({ here }: Props) {
  const { client } = useAuth();
  const [items, setItems] = useState<RiskAlert[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  const [tick, setTick] = useState(0);
  const centroidsRef = useRef<Map<number, { lng: number; lat: number; nombre: string }> | null>(
    null,
  );
  const districtsRef = useRef<
    Array<{
      ubigeo: number;
      distrito: string;
      provincia: string;
      departamento: string;
      total: number;
      avg_monthly: number;
      months: number;
    }>
  >([]);
  const seenRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch(`/data/lima-distritos.geojson?v=2`).then((r) => r.json()),
      client.districts(true),
    ]).then(([geo, dist]) => {
      if (!alive) return;
      centroidsRef.current = districtCentroids(geo);
      districtsRef.current = dist.items || [];
      setTick((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, [client]);

  // Re-evaluar cada minuto (cambio de franja) y al mover GPS
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const centroids = centroidsRef.current;
    const districts = districtsRef.current;
    if (!centroids || !districts.length) return;

    const next = buildRiskAlerts({
      districts,
      hereUbigeo: here?.district?.ubigeo ?? null,
      hereName: here?.district?.nombre ?? null,
      hereLat: here?.lat ?? null,
      hereLng: here?.lng ?? null,
      centroids,
    });

    // Solo empujar alertas nuevas (no re-spamear las ya vistas en esta sesión)
    const fresh = next.filter((a) => !seenRef.current.has(a.id));
    fresh.forEach((a) => seenRef.current.add(a.id));
    if (fresh.length) {
      setItems((prev) => {
        const keep = prev.filter((p) => next.some((n) => n.id === p.id));
        return [...fresh, ...keep].slice(0, 4);
      });
    } else {
      setItems((prev) => prev.filter((p) => next.some((n) => n.id === p.id)));
    }
  }, [here?.district?.ubigeo, here?.lat, here?.lng, tick]);

  const visible = useMemo(
    () => items.filter((a) => !dismissed.has(a.id)),
    [items, dismissed],
  );

  if (!visible.length) return null;

  return (
    <div className="risk-stack" role="status" aria-live="polite">
      {visible.map((a) => (
        <article key={a.id} className={`risk-toast risk-${a.level}`}>
          <div className="risk-ico" aria-hidden>
            {iconFor(a.level)}
          </div>
          <div className="risk-body">
            <strong>{a.title}</strong>
            <p>{a.body}</p>
          </div>
          <button
            type="button"
            className="risk-close"
            aria-label="Cerrar aviso"
            onClick={() => setDismissed((s) => new Set(s).add(a.id))}
          >
            ×
          </button>
        </article>
      ))}
    </div>
  );
}

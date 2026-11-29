"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import type { District } from "@/lib/api";
import type { DistrictProps } from "@/lib/geo";
import { evaluateRisk, type RiskLevel, type RiskReading } from "@/lib/risk";
import { formatShare, shortCrime } from "@/lib/crime";

type Props = {
  hereDistrict: DistrictProps | null;
  selected: { ubigeo: number; nombre: string } | null;
};

const BANDS: { key: RiskLevel; label: string }[] = [
  { key: "bajo", label: "Bajo" },
  { key: "moderado", label: "Moderado" },
  { key: "alto", label: "Alto" },
  { key: "critico", label: "Crítico" },
];

/** Ángulo del arco: -90° (bajo) → +90° (crítico). */
function needleDeg(percent: number) {
  return -90 + (Math.min(100, Math.max(0, percent)) / 100) * 180;
}

export function RiskMeter({ hereDistrict, selected }: Props) {
  const { client } = useAuth();
  const [districts, setDistricts] = useState<District[]>([]);
  const [hour, setHour] = useState(() => new Date().getHours());
  const [focusCrime, setFocusCrime] = useState<{ name: string; share: number } | null>(null);

  useEffect(() => {
    client.districts(true).then((d) => setDistricts(d.items || [])).catch(() => setDistricts([]));
  }, [client]);

  useEffect(() => {
    const sync = () => setHour(new Date().getHours());
    sync();
    const id = setInterval(sync, 30_000);
    return () => clearInterval(id);
  }, []);

  const focusSource = selected ? "seleccion" : hereDistrict ? "gps" : null;

  const reading: RiskReading | null = useMemo(() => {
    if (!districts.length) return null;
    const max = Math.max(1, ...districts.map((d) => d.total || 0));
    // Prioridad: distrito elegido en el mapa → si no hay, ubicación GPS actual
    const focus = selected
      ? { ubigeo: selected.ubigeo, nombre: selected.nombre }
      : hereDistrict
        ? { ubigeo: hereDistrict.ubigeo, nombre: hereDistrict.nombre }
        : null;
    if (!focus) return null;
    const d = districts.find((x) => x.ubigeo === focus.ubigeo);
    if (!d) return null;
    return evaluateRisk(d.total, max, hour, {
      ubigeo: d.ubigeo,
      nombre: focus.nombre || d.distrito,
      avgMonthly: d.avg_monthly,
    });
  }, [districts, hereDistrict, selected, hour]);

  useEffect(() => {
    const u = selected?.ubigeo ?? hereDistrict?.ubigeo;
    if (u == null) {
      setFocusCrime(null);
      return;
    }
    const d = districts.find((x) => x.ubigeo === u);
    if (d?.top_class) {
      setFocusCrime({ name: d.top_class, share: d.top_share || 0 });
      return;
    }
    // Fallback si el listado aún no trae top_class (API vieja)
    client
      .district(u)
      .then((det) => {
        if (det.top_class) setFocusCrime({ name: det.top_class, share: det.top_share || 0 });
        else {
          const top = Object.entries(det.class_share || {}).sort((a, b) => b[1] - a[1])[0];
          setFocusCrime(top ? { name: top[0], share: top[1] } : null);
        }
      })
      .catch(() => setFocusCrime(null));
  }, [selected?.ubigeo, hereDistrict?.ubigeo, districts, client]);

  const deg = reading ? needleDeg(reading.percent) : -90;

  return (
    <div className="gov-panel tight risk-meter-panel">
      <h2>Medidor de riesgo</h2>
      <p className="muted tiny risk-source">
        {focusSource === "seleccion"
          ? "Según distrito seleccionado"
          : focusSource === "gps"
            ? "Según tu ubicación actual"
            : "Sin referencia aún"}
      </p>
      {!reading ? (
        <p className="muted tiny">Selecciona un distrito o activa GPS.</p>
      ) : (
        <>
          <div className={`risk-gauge risk-${reading.level}`} aria-label={`Riesgo ${reading.label}`}>
            <svg viewBox="0 0 200 120" className="risk-gauge-svg" role="img">
              <defs>
                <linearGradient id="riskArc" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#2ee59d" />
                  <stop offset="35%" stopColor="#d3af36" />
                  <stop offset="70%" stopColor="#e8a020" />
                  <stop offset="100%" stopColor="#ff5a5a" />
                </linearGradient>
              </defs>
              {/* Arco de fondo */}
              <path
                d="M 20 100 A 80 80 0 0 1 180 100"
                fill="none"
                stroke="rgba(30, 58, 48, 0.9)"
                strokeWidth="14"
                strokeLinecap="round"
              />
              {/* Arco coloreado */}
              <path
                d="M 20 100 A 80 80 0 0 1 180 100"
                fill="none"
                stroke="url(#riskArc)"
                strokeWidth="14"
                strokeLinecap="round"
                opacity="0.95"
              />
              {/* Marcas */}
              {[0, 0.28, 0.48, 0.72, 1].map((t) => {
                const a = (-90 + t * 180) * (Math.PI / 180);
                const x1 = 100 + Math.cos(a) * 68;
                const y1 = 100 + Math.sin(a) * 68;
                const x2 = 100 + Math.cos(a) * 80;
                const y2 = 100 + Math.sin(a) * 80;
                return (
                  <line
                    key={t}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="rgba(7, 13, 11, 0.85)"
                    strokeWidth="2"
                  />
                );
              })}
              {/* Aguja */}
              <g
                className="risk-needle"
                style={{ transform: `rotate(${deg}deg)`, transformOrigin: "100px 100px" }}
              >
                <line
                  x1="100"
                  y1="100"
                  x2="100"
                  y2="28"
                  stroke="#f2fff8"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="100" cy="100" r="5" fill="#d3af36" stroke="#06241a" strokeWidth="1.5" />
              </g>
            </svg>
            <div className="risk-gauge-readout">
              <strong className={`risk-level-tag risk-${reading.level}`}>
                {reading.label.toUpperCase()}
              </strong>
              <span className="risk-pct mono">{reading.percent}%</span>
            </div>
          </div>

          <div className="risk-bands" role="list">
            {BANDS.map((b) => (
              <span
                key={b.key}
                role="listitem"
                className={`risk-band risk-${b.key}${reading.level === b.key ? " active" : ""}`}
              >
                {b.label}
              </span>
            ))}
          </div>

          <p className="muted tiny risk-meter-meta">
            {reading.nombre} · {reading.window}
            <br />
            Prom. {reading.avgMonthly.toFixed(0)} denuncias/mes · factor hora ×
            {reading.hourFactor.toFixed(2)}
          </p>
          {focusCrime ? (
            <p className="risk-crime-chip">
              Más común: <strong>{shortCrime(focusCrime.name)}</strong>{" "}
              <span className="mono">{formatShare(focusCrime.share)}</span>
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

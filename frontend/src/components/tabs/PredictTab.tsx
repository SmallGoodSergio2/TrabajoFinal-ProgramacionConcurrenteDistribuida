"use client";

import dynamic from "next/dynamic";
import { FormEvent, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import type { District } from "@/lib/api";
import { shortCrime } from "@/lib/crime";
import { ensureFuture, isPastMonth, monthLabel, nextFutureMonth } from "@/lib/dates";

const PredictDistrictMap = dynamic(
  () => import("../PredictDistrictMap").then((m) => m.PredictDistrictMap),
  { ssr: false, loading: () => <div className="pred-map" /> },
);

type Jump = { ubigeo: number; anio: number; mes: number } | null;

export function PredictTab({ jump }: { jump: Jump }) {
  const { client } = useAuth();
  const future0 = useMemo(() => nextFutureMonth(), []);
  const [districts, setDistricts] = useState<District[]>([]);
  const [ubigeo, setUbigeo] = useState("");
  const [anio, setAnio] = useState(future0.anio);
  const [mes, setMes] = useState(future0.mes);
  const [out, setOut] = useState<ReactNode>(
    <span className="muted">Sin consulta aún.</span>,
  );

  const selectedDist = useMemo(
    () => districts.find((d) => String(d.ubigeo) === ubigeo) || null,
    [districts, ubigeo],
  );

  useEffect(() => {
    client.districts(true).then((d) => {
      const items = (d.items || []).slice().sort((a, b) => a.distrito.localeCompare(b.distrito));
      setDistricts(items);
      if (items[0] && !ubigeo) setUbigeo(String(items[0].ubigeo));
    });
    const f = nextFutureMonth();
    setAnio(f.anio);
    setMes(f.mes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  useEffect(() => {
    if (!jump) return;
    const f = ensureFuture(jump.anio, jump.mes);
    setUbigeo(String(jump.ubigeo));
    setAnio(f.anio);
    setMes(f.mes);
    void run(jump.ubigeo, f.anio, f.mes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump]);

  async function run(u: number, a: number, m: number) {
    const fut = ensureFuture(a, m);
    if (fut.anio !== a || fut.mes !== m) {
      setAnio(fut.anio);
      setMes(fut.mes);
    }
    setOut(<span className="muted">Consultando cluster…</span>);
    try {
      const r = await client.predict(u, fut.anio, fut.mes);
      const probs = Object.entries(r.probs || {}).sort((x, y) => y[1] - x[1]);
      const distName =
        districts.find((d) => d.ubigeo === r.ubigeo)?.distrito ||
        selectedDist?.distrito ||
        String(r.ubigeo);
      setOut(
        <div className="pred-out">
          <p className="pred-horizon">
            Horizonte <strong>{monthLabel(r.anio, r.mes)}</strong> · {distName}
          </p>
          <p>
            <strong>{shortCrime(r.top_class)}</strong> · {(r.top_prob * 100).toFixed(1)}%
          </p>
          <p className="muted tiny">
            Predicción a futuro · {r.latency_ms?.toFixed?.(2)} ms · nodos {r.nodes} ·{" "}
            {r.cached ? "caché" : "live"}
          </p>
          {probs.map(([k, v]) => (
            <div key={k}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{shortCrime(k)}</span>
                <span>{(v * 100).toFixed(1)}%</span>
              </div>
              <div className="bar">
                <span style={{ width: `${Math.max(2, v * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>,
      );
    } catch (e) {
      setOut(<span className="error">{e instanceof Error ? e.message : "error"}</span>);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (isPastMonth(anio, mes)) {
      const f = nextFutureMonth();
      setAnio(f.anio);
      setMes(f.mes);
      setOut(
        <span className="error">
          La predicción es a futuro. Ajustado a {monthLabel(f.anio, f.mes)}.
        </span>,
      );
      void run(Number(ubigeo), f.anio, f.mes);
      return;
    }
    void run(Number(ubigeo), Number(anio), Number(mes));
  }

  const minYear = new Date().getFullYear();

  return (
    <div className="split pred-split">
      <div className="gov-panel fill pred-left">
        <h2>Consulta de predicción</h2>
        <p className="muted tiny pred-hint">
          Horizonte operativo a futuro (no histórico). El mapa muestra el distrito elegido.
        </p>
        <form className="form-inline" onSubmit={onSubmit}>
          <label>
            Distrito
            <select value={ubigeo} onChange={(e) => setUbigeo(e.target.value)} required>
              {districts.map((d) => (
                <option key={d.ubigeo} value={d.ubigeo}>
                  {d.distrito} ({d.ubigeo})
                </option>
              ))}
            </select>
          </label>
          <label>
            Año
            <input
              type="number"
              min={minYear}
              max={minYear + 3}
              value={anio}
              onChange={(e) => setAnio(Number(e.target.value))}
              required
            />
          </label>
          <label>
            Mes
            <input
              type="number"
              min={1}
              max={12}
              value={mes}
              onChange={(e) => setMes(Number(e.target.value))}
              required
            />
          </label>
          <button className="btn primary" type="submit">
            Ejecutar RF
          </button>
        </form>
        <PredictDistrictMap
          ubigeo={ubigeo ? Number(ubigeo) : null}
          nombre={selectedDist?.distrito}
        />
      </div>
      <div className="gov-panel fill">
        <h2>Resultado · {monthLabel(anio, mes)}</h2>
        <div className="scroll-inner">{out}</div>
      </div>
    </div>
  );
}

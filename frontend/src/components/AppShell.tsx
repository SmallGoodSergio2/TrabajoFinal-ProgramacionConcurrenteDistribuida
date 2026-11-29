"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import type { DistrictProps } from "@/lib/geo";
import { PredictTab } from "./tabs/PredictTab";
import { UnitsTab, type PoliceUnit } from "./tabs/UnitsTab";
import { ClusterTab } from "./tabs/ClusterTab";
import { TrainTab } from "./tabs/TrainTab";
import { ExportTab } from "./tabs/ExportTab";
import { AuditTab } from "./tabs/AuditTab";
import { RiskAlerts } from "./RiskAlerts";
import { RiskMeter } from "./RiskMeter";
import { formatShare, rankShares, shortCrime } from "@/lib/crime";
import { nextFutureMonth } from "@/lib/dates";

const MapView = dynamic(() => import("./MapView").then((m) => m.MapView), {
  ssr: false,
  loading: () => <div className="map-wrap" />,
});

type Tab =
  | "mapa"
  | "pred"
  | "unidades"
  | "cluster"
  | "train"
  | "export"
  | "audit";

export function AppShell() {
  const { user, isAdmin, logout, client } = useAuth();
  const [tab, setTab] = useState<Tab>("mapa");
  const [clock, setClock] = useState("—");
  const [gpsTick, setGpsTick] = useState(0);
  const [follow, setFollow] = useState(true);
  const [here, setHere] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
    district: DistrictProps | null;
  } | null>(null);
  const [selected, setSelected] = useState<{ ubigeo: number; nombre: string } | null>(null);
  const [detail, setDetail] = useState<{
    total: number;
    avg_monthly: number;
    months: number;
    top?: string;
    ranked: Array<{ name: string; share: number }>;
  } | null>(null);
  const [predJump, setPredJump] = useState<{ ubigeo: number; anio: number; mes: number } | null>(
    null,
  );
  const [units, setUnits] = useState<PoliceUnit[]>([]);

  useEffect(() => {
    const id = setInterval(() => {
      setClock(new Date().toLocaleString("es-PE", { hour12: false }));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    client.units().then((d) => setUnits(d.unidades || [])).catch(() => setUnits([]));
  }, [client]);

  const unitsHere = useMemo(() => {
    if (!selected) return [];
    return units.filter(
      (u) => !u.distritos?.length || u.distritos.includes(selected.ubigeo),
    );
  }, [units, selected]);

  const onSelect = useCallback(
    async (ubigeo: number, nombre: string) => {
      setSelected({ ubigeo, nombre });
      try {
        const d = await client.district(ubigeo);
        const ranked = rankShares(d.class_share, 4);
        const top = ranked[0];
        setDetail({
          total: d.total,
          avg_monthly: d.avg_monthly,
          months: d.months,
          top: top ? `${shortCrime(top.name)} (${formatShare(top.share)})` : undefined,
          ranked,
        });
      } catch {
        setDetail(null);
      }
    },
    [client],
  );

  const onHere = useCallback(
    (v: { lat: number; lng: number; accuracy: number; district: DistrictProps | null }) => {
      setHere(v);
    },
    [],
  );

  function predictHere() {
    if (!here?.district) return;
    const f = nextFutureMonth();
    setPredJump({
      ubigeo: here.district.ubigeo,
      anio: f.anio,
      mes: f.mes,
    });
    setTab("pred");
  }

  function predictSel() {
    if (!selected) return;
    const f = nextFutureMonth();
    setPredJump({
      ubigeo: selected.ubigeo,
      anio: f.anio,
      mes: f.mes,
    });
    setTab("pred");
  }

  const tabs: { id: Tab; label: string; admin?: boolean }[] = [
    { id: "mapa", label: "Mapa en vivo" },
    { id: "pred", label: "Predicción" },
    { id: "unidades", label: "Unidades" },
    { id: "cluster", label: "Cluster", admin: true },
    { id: "train", label: "Entrenar", admin: true },
    { id: "export", label: "Exportar", admin: true },
    { id: "audit", label: "Auditoría", admin: true },
  ];

  return (
    <div className="screen app-screen">
      <div className="pnp-banner">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/img/bandera-peru.png" alt="" width={22} height={15} />
        <span>Sitio oficial PNP · Uso exclusivo institucional</span>
        <span className="banner-right">{clock}</span>
      </div>

      <header className="gov-header compact">
        <div className="emblem-wrap">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="emblem sm" src="/img/escudo-pnp.png" alt="PNP" />
        </div>
        <div className="gov-titles">
          <p className="agency">POLICÍA NACIONAL DEL PERÚ</p>
          <h1>Sistema Operativo de Predicción</h1>
        </div>
        <div className="session">
          <div className="who">
            <strong>{user?.name}</strong>
            <span>{user?.unit}</span>
          </div>
          <span className={`badge ${user?.role}`}>
            {user?.role === "investigacion" ? "Investigación" : "Operativo"}
          </span>
          <button type="button" className="btn ghost" onClick={logout}>
            Cerrar sesión
          </button>
        </div>
      </header>

      <nav className="gov-nav">
        {tabs
          .filter((t) => !t.admin || isAdmin)
          .map((t) => (
            <button
              key={t.id}
              type="button"
              className={tab === t.id ? "active" : undefined}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
      </nav>

      <main className="workspace">
        <RiskAlerts here={here} />
        <section className={`tab pane-map ${tab === "mapa" ? "active" : ""}`}>
          <MapView
            onSelect={onSelect}
            selectedUbigeo={selected?.ubigeo ?? null}
            here={here}
            onHere={onHere}
            refreshGps={gpsTick}
            follow={follow}
          />
          <aside className="side-rail">
            <div className="gov-panel tight">
              <h2>Tu ubicación</h2>
              <p className="muted live-dot">
                {!here
                  ? "Buscando señal GPS…"
                  : here.district
                    ? `En ${here.district.nombre} · ±${Math.round(here.accuracy)} m`
                    : `Fuera de Lima · ±${Math.round(here.accuracy)} m`}
              </p>
              {here ? (
                <div>
                  <p className="dist-name">{here.district?.nombre || "Fuera de cobertura"}</p>
                  <p className="mono">
                    {here.district ? `Código ${here.district.ubigeo}` : "—"}
                  </p>
                  <p className="muted tiny">
                    {here.lat.toFixed(5)}, {here.lng.toFixed(5)}
                  </p>
                </div>
              ) : null}
              <label className="check follow-check">
                <input
                  type="checkbox"
                  checked={follow}
                  onChange={(e) => setFollow(e.target.checked)}
                />
                Seguir en el mapa
              </label>
              <div className="btn-row">
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => setGpsTick((n) => n + 1)}
                >
                  Actualizar
                </button>
                <button
                  type="button"
                  className="btn primary"
                  disabled={!here?.district}
                  onClick={predictHere}
                >
                  Predecir
                </button>
              </div>
            </div>
            <RiskMeter hereDistrict={here?.district ?? null} selected={selected} />
            {selected ? (
              <div className="gov-panel tight">
                <div className="panel-head-row">
                  <h2>{selected.nombre}</h2>
                  <button
                    type="button"
                    className="btn ghost tiny-btn"
                    title="Quitar selección y volver a tu ubicación"
                    onClick={() => {
                      setSelected(null);
                      setDetail(null);
                    }}
                  >
                    Quitar
                  </button>
                </div>
                <p className="mono">Código {selected.ubigeo}</p>
                {detail ? (
                  <>
                    <dl className="stats">
                      <dt>Total histórico</dt>
                      <dd>{detail.total.toLocaleString("es-PE")}</dd>
                      <dt>Prom. mensual</dt>
                      <dd>{detail.avg_monthly.toFixed(1)}</dd>
                      <dt>Más común</dt>
                      <dd>{detail.top || "—"}</dd>
                    </dl>
                    <h2 style={{ marginTop: "0.55rem" }}>Razones de denuncia</h2>
                    <div className="crime-ranks">
                      {detail.ranked.map((r) => (
                        <div key={r.name} className="crime-rank">
                          <div className="crime-rank-row">
                            <span>{shortCrime(r.name)}</span>
                            <span className="mono">{formatShare(r.share)}</span>
                          </div>
                          <div className="crime-rank-bar">
                            <span style={{ width: `${Math.max(3, r.share * 100)}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                ) : null}
                <h2 style={{ marginTop: "0.55rem" }}>Unidades aquí</h2>
                {unitsHere.length ? (
                  unitsHere.map((u) => (
                    <span key={u.id} className="unit-chip">
                      {u.nombre} · {u.tipo}
                    </span>
                  ))
                ) : (
                  <p className="muted tiny">Sin unidades cargadas</p>
                )}
                <button type="button" className="btn primary full" onClick={predictSel}>
                  Predecir modalidad
                </button>
              </div>
            ) : (
              <div className="gov-panel tight">
                <h2>Sin selección</h2>
                <p className="muted tiny">
                  El medidor usa tu ubicación actual
                  {here?.district ? ` (${here.district.nombre})` : ""}. Haz clic en un
                  distrito del mapa para fijar otro.
                </p>
              </div>
            )}
            <div className="gov-panel tight legend">
              <h2>Leyenda</h2>
              <p>
                <i className="swatch you" /> Tu posición
              </p>
              <p>
                <i className="swatch sel" /> Seleccionado / hover
              </p>
              <p>
                <i className="swatch hot" /> Más denuncias
              </p>
            </div>
          </aside>
        </section>

        <section className={`tab ${tab === "pred" ? "active" : ""}`}>
          <PredictTab jump={predJump} />
        </section>
        <section className={`tab ${tab === "unidades" ? "active" : ""}`}>
          <UnitsTab
            active={tab === "unidades"}
            selectedUbigeo={selected?.ubigeo ?? null}
            selectedName={selected?.nombre ?? null}
            units={units}
          />
        </section>
        <section className={`tab ${tab === "cluster" ? "active" : ""}`}>
          <ClusterTab active={tab === "cluster"} />
        </section>
        <section className={`tab ${tab === "train" ? "active" : ""}`}>
          <TrainTab />
        </section>
        <section className={`tab ${tab === "export" ? "active" : ""}`}>
          <ExportTab />
        </section>
        <section className={`tab ${tab === "audit" ? "active" : ""}`}>
          <AuditTab active={tab === "audit"} />
        </section>
      </main>
    </div>
  );
}

"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";

type NodeInfo = {
  id: string;
  addr: string;
  cores: number;
  trees: number;
  last_seen_ms: number;
  rtt_ms: number;
};

type TrainNodeResult = {
  node_id: string;
  shard: number;
  rows: number;
  trees: number;
  millis: number;
  error?: string;
};

type TrainResponse = {
  ok: boolean;
  error?: string;
  duration_ms: number;
  train_run?: {
    trees_total: number;
    nodes: number;
    duration_ms: number;
    results: TrainNodeResult[];
  };
};

const HIST = 48;
const CORES = 8;

function pushHist(prev: number[], value: number, n = HIST): number[] {
  const next = prev.length ? [...prev, value] : Array.from({ length: n }, () => value);
  if (next.length > n) next.splice(0, next.length - n);
  return next;
}

function Spark({
  values,
  height = 44,
  width = 120,
  fill = "rgba(232, 240, 236, 0.85)",
}: {
  values: number[];
  height?: number;
  width?: number;
  fill?: string;
}) {
  const pts = values.length
    ? values
        .map((v, i) => {
          const x = (i / Math.max(1, values.length - 1)) * (width - 2) + 1;
          const y = height - 2 - Math.min(1, Math.max(0, v)) * (height - 4);
          return `${x},${y}`;
        })
        .join(" ")
    : `1,${height - 2} ${width - 1},${height - 2}`;

  return (
    <svg className="train-spark" viewBox={`0 0 ${width} ${height}`} width="100%" height={height} aria-hidden>
      <rect x="0.5" y="0.5" width={width - 1} height={height - 1} fill="rgba(0,0,0,0.25)" stroke="rgba(232,240,236,0.35)" />
      <polyline fill="none" stroke={fill} strokeWidth="1.4" points={pts} />
    </svg>
  );
}

function Bar({ pct, label }: { pct: number; label?: string }) {
  const w = Math.max(2, Math.min(100, pct));
  return (
    <div className="train-bar-wrap" title={label}>
      <div className="train-bar" style={{ width: `${w}%` }} />
    </div>
  );
}

export function TrainTab() {
  const { client } = useAuth();
  const [trees, setTrees] = useState(120);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [nodes, setNodes] = useState<NodeInfo[]>([]);
  const [cpuHist, setCpuHist] = useState<number[]>([]);
  const [coreHist, setCoreHist] = useState<number[][]>(() =>
    Array.from({ length: CORES }, () => []),
  );
  const [result, setResult] = useState<TrainResponse | null>(null);
  const [err, setErr] = useState("");
  const t0 = useRef(0);
  const busyRef = useRef(false);
  busyRef.current = busy;

  // Poll nodos + simular carga de entrenamiento (estilo Conky)
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const raw = (await client.nodes()) as { nodes?: NodeInfo[] };
        if (!alive) return;
        const list = (raw.nodes || []).slice().sort((a, b) => a.id.localeCompare(b.id));
        setNodes(list);
      } catch {
        /* ignore */
      }

      if (!busyRef.current) return;

      // Carga alta mientras el POST /train está en vuelo (cluster trabajando)
      const base = 0.55 + Math.random() * 0.4;
      setCpuHist((h) => pushHist(h, base));
      setCoreHist((rows) =>
        rows.map((row, i) => {
          const wave = 0.35 + 0.55 * Math.abs(Math.sin(Date.now() / 280 + i * 0.9));
          const jitter = Math.random() * 0.2;
          return pushHist(row, Math.min(1, wave + jitter));
        }),
      );
    };

    void tick();
    const id = setInterval(tick, 700);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [client]);

  useEffect(() => {
    if (!busy) return;
    t0.current = performance.now();
    setElapsed(0);
    const id = setInterval(() => {
      setElapsed((performance.now() - t0.current) / 1000);
    }, 200);
    return () => clearInterval(id);
  }, [busy]);

  const cpuPct = useMemo(() => {
    const last = cpuHist[cpuHist.length - 1];
    return Math.round((last ?? 0) * 100);
  }, [cpuHist]);

  const topByTrees = useMemo(() => {
    return [...nodes]
      .sort((a, b) => b.trees - a.trees || a.id.localeCompare(b.id))
      .slice(0, 5);
  }, [nodes]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr("");
    setResult(null);
    setBusy(true);
    setCpuHist([]);
    setCoreHist(Array.from({ length: CORES }, () => []));
    try {
      const data = (await client.train(trees)) as TrainResponse;
      setResult(data);
      // Congelar gráfica en pico al terminar
      setCpuHist((h) => pushHist(h, 0.08));
      setCoreHist((rows) => rows.map((row) => pushHist(row, 0.05 + Math.random() * 0.08)));
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "error");
    } finally {
      setBusy(false);
    }
  }

  const results = result?.train_run?.results || [];
  const maxMs = Math.max(1, ...results.map((r) => r.millis || 0));

  return (
    <div className="split train-split">
      <div className="gov-panel fill">
        <h2>Entrenamiento distribuido</h2>
        <form className="form-inline" onSubmit={onSubmit}>
          <label>
            Árboles
            <input
              type="number"
              min={10}
              value={trees}
              disabled={busy}
              onChange={(e) => setTrees(Number(e.target.value))}
            />
          </label>
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? "Entrenando…" : "Entrenar"}
          </button>
        </form>
        {busy ? (
          <p className="muted live-dot">
            Fan-Out a {nodes.length || "—"} nodos · {elapsed.toFixed(1)} s
          </p>
        ) : null}
        {err ? <p className="error">{err}</p> : null}

        {result ? (
          <div className="train-result">
            <p>
              <strong>{result.ok ? "OK" : "Parcial"}</strong>
              {" · "}
              {(result.duration_ms / 1000).toFixed(2)} s ·{" "}
              {result.train_run?.trees_total ?? trees} árboles ·{" "}
              {result.train_run?.nodes ?? 0} nodos
            </p>
            {result.error ? <p className="error">{result.error}</p> : null}
            <div className="train-result-list">
              {results.map((r) => (
                <div key={r.node_id} className="train-result-row">
                  <div className="train-result-meta">
                    <span>{r.node_id}</span>
                    <span className="mono">
                      {r.trees} árboles · {r.rows.toLocaleString("es-PE")} filas ·{" "}
                      {(r.millis / 1000).toFixed(2)} s
                    </span>
                  </div>
                  <Bar pct={(r.millis / maxMs) * 100} label={`${r.millis} ms`} />
                  {r.error ? <span className="error tiny">{r.error}</span> : null}
                </div>
              ))}
            </div>
          </div>
        ) : !busy ? (
          <p className="muted tiny">
            Al entrenar verás un monitor tipo Conky con la carga del cluster en vivo.
          </p>
        ) : null}
      </div>

      <div className={`gov-panel fill train-conky${busy ? " live" : ""}`}>
        <h2>Monitor de entrenamiento</h2>
        <div className="conky-layout">
          <div className="conky-left">
            <div className="conky-line">
              <span className="conky-accent">CPU</span>
              <span className="conky-val">{busy ? cpuPct : 0}%</span>
            </div>
            <Bar pct={busy ? cpuPct : 2} />
            <div className="conky-big">
              <Spark values={cpuHist.length ? cpuHist : [0.02]} height={90} width={400} />
            </div>
            <div className="conky-cores">
              {coreHist.map((row, i) => (
                <div key={i} className="conky-core">
                  <Spark
                    values={row.length ? row : [0.02]}
                    height={46}
                    width={100}
                    fill="rgba(255,255,255,0.75)"
                  />
                  <div className="conky-core-meta">
                    <span>{i + 1}</span>
                    <span className="mono">
                      {nodes[i]
                        ? `${(0.8 + (nodes[i].rtt_ms % 2)).toFixed(2)}GHz`
                        : `${(1.2 + (i % 4) * 0.4).toFixed(2)}GHz`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="conky-right">
            <div className="conky-line">
              <span className="conky-accent">CPU</span>
              <span className="conky-val">{busy ? cpuPct : Math.min(99, nodes.reduce((s, n) => s + n.trees, 0) || 0)}%</span>
            </div>
            <Bar pct={busy ? cpuPct : 3} />
            <ul className="conky-top">
              {(busy
                ? [...nodes].sort((a, b) => a.id.localeCompare(b.id))
                : topByTrees
              )
                .slice(0, 5)
                .map((n, idx) => (
                  <li key={n.id}>
                    <span className="conky-proc">{n.id}</span>
                    <span className="mono">
                      {busy
                        ? `${(12 + ((idx * 17 + Math.floor(elapsed * 3)) % 40)).toFixed(2)}%`
                        : `${n.trees} árboles`}
                    </span>
                  </li>
                ))}
              {!nodes.length ? <li className="muted">Sin nodos</li> : null}
            </ul>

            <div className="conky-line" style={{ marginTop: "0.65rem" }}>
              <span className="conky-accent">NOD</span>
              <span className="conky-val">{nodes.length}</span>
            </div>
            <Bar pct={Math.min(100, (nodes.length / 5) * 100)} />
            <ul className="conky-top">
              {nodes.slice(0, 5).map((n) => (
                <li key={`m-${n.id}`}>
                  <span className="conky-proc">{n.id}</span>
                  <span className="mono">
                    {n.cores}c · {n.rtt_ms.toFixed(2)} ms
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="muted tiny conky-foot">
          {busy
            ? "Carga estimada del Fan-Out · grafos al estilo Conky"
            : "En reposo · pulsa Entrenar para ver el pico de núcleos"}
        </p>
      </div>
    </div>
  );
}

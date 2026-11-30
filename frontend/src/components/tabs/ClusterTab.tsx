"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";

type ClusterStatus = {
  type?: string;
  time?: string;
  nodes?: number;
  node_list?: unknown;
  data_ready?: boolean;
  training?: boolean;
  classes?: number;
  districts?: number;
};

function wsURL(): string {
  const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
  if (base) {
    const u = new URL(base);
    u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
    u.pathname = "/ws";
    u.search = "";
    u.hash = "";
    return u.toString();
  }
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws`;
}

export function ClusterTab({ active }: { active: boolean }) {
  const { client } = useAuth();
  const [nodes, setNodes] = useState("—");
  const [health, setHealth] = useState("—");
  const [live, setLive] = useState("conectando…");
  const [wsState, setWsState] = useState<"off" | "live" | "error">("off");

  useEffect(() => {
    if (!active) return;
    Promise.all([client.nodes(), client.health()])
      .then(([n, h]) => {
        setNodes(JSON.stringify(n, null, 2));
        setHealth(JSON.stringify(h, null, 2));
      })
      .catch((e) => {
        setHealth(e instanceof Error ? e.message : "error");
      });
  }, [active, client]);

  useEffect(() => {
    if (!active) return;
    let closed = false;
    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;

    const connect = () => {
      if (closed) return;
      try {
        ws = new WebSocket(wsURL());
      } catch {
        setWsState("error");
        setLive("no se pudo abrir WebSocket");
        return;
      }
      ws.onopen = () => setWsState("live");
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as ClusterStatus;
          if (msg.type && msg.type !== "cluster_status") return;
          setLive(JSON.stringify(msg, null, 2));
          if (msg.node_list) setNodes(JSON.stringify(msg.node_list, null, 2));
        } catch {
          /* ignore */
        }
      };
      ws.onerror = () => setWsState("error");
      ws.onclose = () => {
        setWsState("off");
        if (!closed) retry = setTimeout(connect, 2500);
      };
    };
    connect();
    return () => {
      closed = true;
      if (retry) clearTimeout(retry);
      ws?.close();
    };
  }, [active]);

  return (
    <div className="split">
      <div className="gov-panel fill">
        <h2>Nodos {wsState === "live" ? "(WS en vivo)" : ""}</h2>
        <pre className="mono-block scroll-inner">{nodes}</pre>
      </div>
      <div className="gov-panel fill">
        <h2>Salud / stream</h2>
        <p className="lede">
          Canal <code>/ws</code> · estado: <strong>{wsState}</strong>
        </p>
        <pre className="mono-block scroll-inner">{live}</pre>
        <pre className="mono-block scroll-inner">{health}</pre>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";

export function ClusterTab({ active }: { active: boolean }) {
  const { client } = useAuth();
  const [nodes, setNodes] = useState("—");
  const [health, setHealth] = useState("—");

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

  return (
    <div className="split">
      <div className="gov-panel fill">
        <h2>Nodos</h2>
        <pre className="mono-block scroll-inner">{nodes}</pre>
      </div>
      <div className="gov-panel fill">
        <h2>Salud</h2>
        <pre className="mono-block scroll-inner">{health}</pre>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";

export function AuditTab({ active }: { active: boolean }) {
  const { client } = useAuth();
  const [out, setOut] = useState("—");

  useEffect(() => {
    if (!active) return;
    client
      .audit()
      .then((d) => setOut(JSON.stringify(d.items || [], null, 2)))
      .catch((e) => setOut(e instanceof Error ? e.message : "error"));
  }, [active, client]);

  return (
    <div className="gov-panel fill">
      <h2>Bitácora de seguridad</h2>
      <pre className="mono-block scroll-inner">{out}</pre>
    </div>
  );
}

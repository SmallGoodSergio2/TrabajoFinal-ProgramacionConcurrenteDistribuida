"use client";

import { FormEvent, useState } from "react";
import { useAuth } from "@/lib/auth";

export function ExportTab() {
  const { client } = useAuth();
  const now = new Date();
  const [pass, setPass] = useState("");
  const [anio, setAnio] = useState(Math.min(now.getFullYear(), 2024));
  const [mes, setMes] = useState(now.getMonth() + 1);
  const [lima, setLima] = useState(true);
  const [msg, setMsg] = useState("");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMsg("Cifrando paquete…");
    try {
      const data = await client.exportEncrypted({
        passphrase: pass,
        anio,
        mes,
        lima_only: lima,
      });
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = data.filename || "pnp-export.pnpenc.json";
      a.click();
      URL.revokeObjectURL(a.href);
      setMsg(
        `Listo: ${data.filename} (${data.bytes_plain} bytes → ${data.alg}). Conserva la passphrase.`,
      );
      setPass("");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "error");
    }
  }

  return (
    <div className="gov-panel fill">
      <h2>Exportación cifrada</h2>
      <p className="muted tiny">AES-256-GCM + scrypt. La passphrase no se almacena.</p>
      <form className="form-inline" onSubmit={onSubmit}>
        <label>
          Passphrase (≥12)
          <input
            type="password"
            minLength={12}
            required
            autoComplete="new-password"
            value={pass}
            onChange={(e) => setPass(e.target.value)}
          />
        </label>
        <label>
          Año
          <input type="number" value={anio} onChange={(e) => setAnio(Number(e.target.value))} />
        </label>
        <label>
          Mes
          <input
            type="number"
            min={1}
            max={12}
            value={mes}
            onChange={(e) => setMes(Number(e.target.value))}
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={lima} onChange={(e) => setLima(e.target.checked)} /> Solo
          Lima
        </label>
        <button className="btn primary" type="submit">
          Generar .pnpenc
        </button>
      </form>
      <p className="muted tiny">{msg}</p>
    </div>
  );
}

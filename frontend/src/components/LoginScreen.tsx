"use client";

import { FormEvent, useState } from "react";
import { useAuth } from "@/lib/auth";

export function LoginScreen() {
  const { login } = useAuth();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const fd = new FormData(e.target as HTMLFormElement);
    try {
      await login(String(fd.get("username") || ""), String(fd.get("password") || ""));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesión");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="screen login-screen">
      <div className="pnp-banner">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/img/bandera-peru.png" alt="" width={22} height={15} />
        <span>Sitio oficial de la Policía Nacional del Perú · Acceso restringido</span>
      </div>
      <header className="gov-header">
        <div className="emblem-wrap">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="emblem" src="/img/escudo-pnp.png" alt="Emblema PNP" />
        </div>
        <div className="gov-titles">
          <p className="agency">POLICÍA NACIONAL DEL PERÚ</p>
          <h1>Sistema Operativo de Predicción</h1>
          <p className="sub">Lima Metropolitana</p>
        </div>
        <div className="emblem-wrap peru">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="emblem peru" src="/img/escudo-peru.png" alt="Escudo del Perú" />
        </div>
      </header>
      <div className="login-body">
        <section className="gov-panel login-box">
          <h2>Ingreso al sistema</h2>
          <p className="lede">Solo personal autorizado. Las sesiones quedan registradas.</p>
          <form onSubmit={onSubmit}>
            <label htmlFor="login-user">Usuario</label>
            <input id="login-user" name="username" required autoComplete="username" />
            <label htmlFor="login-pass">Contraseña</label>
            <input
              id="login-pass"
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? "Validando…" : "Ingresar"}
            </button>
            {error ? <p className="error">{error}</p> : null}
          </form>
        </section>
        <aside className="gov-panel login-info">
          <h2>Aviso</h2>
          <ul>
            <li>La sesión caduca automáticamente tras varias horas.</li>
            <li>Tras varios intentos fallidos, el acceso se bloquea temporalmente.</li>
            <li>La información del sistema es de uso interno.</li>
          </ul>
          <div className="motto">DIOS · PATRIA · LEY</div>
        </aside>
      </div>
    </div>
  );
}

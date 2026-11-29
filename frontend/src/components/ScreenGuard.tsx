"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * Controles de sesión sensible: sin selección de texto, sin arrastre de
 * imágenes y cobertura al detectar captura / pérdida de foco.
 * (En navegador no existe bloqueo absoluto de screenshots.)
 */
export function ScreenGuard({ children }: { children: ReactNode }) {
  const [veiled, setVeiled] = useState(false);

  useEffect(() => {
    const veil = () => setVeiled(true);
    const unveil = () => setVeiled(false);

    const onKey = (e: KeyboardEvent) => {
      const key = e.key?.toLowerCase?.() || "";
      const code = e.code || "";
      // PrintScreen / SysRq
      if (key === "printscreen" || code === "PrintScreen") {
        e.preventDefault();
        veil();
        try {
          void navigator.clipboard?.writeText?.("");
        } catch {
          /* ignore */
        }
        return;
      }
      // Atajos habituales de captura / guardar
      if (
        (e.metaKey || e.ctrlKey) &&
        (e.shiftKey || e.altKey) &&
        ["s", "3", "4", "5", "p"].includes(key)
      ) {
        e.preventDefault();
        veil();
      }
      // Ctrl+P / Cmd+P (impresión ≈ captura)
      if ((e.metaKey || e.ctrlKey) && key === "p") {
        e.preventDefault();
        veil();
      }
    };

    const onContext = (e: Event) => {
      e.preventDefault();
    };

    const onDrag = (e: DragEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      if (t.closest("img, svg, canvas, picture, video, .map-wrap, [data-no-drag]")) {
        e.preventDefault();
      }
    };

    const onSelectStart = (e: Event) => {
      e.preventDefault();
    };

    const onCopy = (e: ClipboardEvent) => {
      // Evita copiar contenido sensible al portapapeles
      e.preventDefault();
    };

    const onVis = () => {
      if (document.hidden) veil();
      else unveil();
    };

    const onBlur = () => veil();
    const onFocus = () => unveil();

    document.addEventListener("keydown", onKey, true);
    document.addEventListener("keyup", onKey, true);
    document.addEventListener("contextmenu", onContext, true);
    document.addEventListener("dragstart", onDrag, true);
    document.addEventListener("selectstart", onSelectStart, true);
    document.addEventListener("copy", onCopy, true);
    document.addEventListener("cut", onCopy, true);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);

    // Marcar imágenes como no arrastrables
    const markImgs = () => {
      document.querySelectorAll("img").forEach((img) => {
        img.setAttribute("draggable", "false");
        img.setAttribute("data-no-drag", "1");
      });
    };
    markImgs();
    const mo = new MutationObserver(markImgs);
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("keyup", onKey, true);
      document.removeEventListener("contextmenu", onContext, true);
      document.removeEventListener("dragstart", onDrag, true);
      document.removeEventListener("selectstart", onSelectStart, true);
      document.removeEventListener("copy", onCopy, true);
      document.removeEventListener("cut", onCopy, true);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      mo.disconnect();
    };
  }, []);

  return (
    <div className="screen-guard-root">
      {children}
      <div className="screen-watermark" aria-hidden>
        PNP · USO INSTITUCIONAL · PROHIBIDA LA CAPTURA
      </div>
      {veiled ? (
        <div className="screen-veil" role="dialog" aria-modal="true">
          <div className="screen-veil-card">
            <strong>Captura no autorizada</strong>
            <p>
              Este sistema es de uso exclusivo de la Policía Nacional del Perú.
              Está prohibido fotografiar, grabar o capturar la pantalla.
            </p>
            <button type="button" className="btn primary" onClick={() => setVeiled(false)}>
              Continuar sesión
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

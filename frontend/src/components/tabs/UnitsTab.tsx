"use client";

export type PoliceUnit = {
  id: string;
  nombre: string;
  tipo: string;
  alcance: string;
  cobertura: string;
  nota?: string;
  distritos: number[];
};

type Props = {
  active: boolean;
  selectedUbigeo: number | null;
  selectedName: string | null;
  units: PoliceUnit[];
};

export function UnitsTab({ active, selectedUbigeo, selectedName, units }: Props) {
  if (!active) return null;

  const covers = (u: PoliceUnit) =>
    selectedUbigeo == null ||
    !u.distritos?.length ||
    u.distritos.includes(selectedUbigeo);

  const sorted = [...units].sort((a, b) => {
    const order = { Dirección: 0, División: 1, Departamento: 2, "Grupo especial": 3 } as Record<
      string,
      number
    >;
    return (order[a.tipo] ?? 9) - (order[b.tipo] ?? 9);
  });

  return (
    <div className="gov-panel fill">
      <h2>Unidades por distrito</h2>
      <p className="muted tiny">
        {selectedUbigeo
          ? `Mostrando cobertura de ${selectedName} (${selectedUbigeo}). Cada distrito tiene DIVINCRI zonal + DIRINCRI; algunos tienen DEPINCRI o Halcones.`
          : "Selecciona un distrito en el mapa para filtrar. Aquí ves todas las unidades de referencia."}
      </p>
      <div className="units scroll-inner">
        {sorted.map((u) => {
          const hit = covers(u);
          if (selectedUbigeo && !hit) return null;
          return (
            <article key={u.id} className={`unit${hit && selectedUbigeo ? " active-unit" : ""}`}>
              <span className="tipo">
                {u.tipo} · {u.alcance}
              </span>
              <strong>{u.nombre}</strong>
              <span>{u.cobertura}</span>
              {u.nota ? <span className="muted">{u.nota}</span> : null}
            </article>
          );
        })}
      </div>
    </div>
  );
}

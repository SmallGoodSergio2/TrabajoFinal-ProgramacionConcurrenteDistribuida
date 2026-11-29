export type Role = "investigacion" | "policia";

export type User = {
  username: string;
  name: string;
  role: Role;
  unit: string;
  exp?: number;
};

export type District = {
  ubigeo: number;
  distrito: string;
  provincia: string;
  departamento: string;
  total: number;
  avg_monthly: number;
  months: number;
  top_class?: string;
  top_share?: number;
};

/** En Vercel: URL pública de la API en la VM. En local vacío → rewrites de Next. */
const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");

function url(path: string): string {
  if (!API_BASE) return path;
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

async function parse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const err = (data as { error?: string })?.error || res.statusText || "error";
    const e = new Error(err) as Error & { status?: number };
    e.status = res.status;
    throw e;
  }
  return data as T;
}

export function api(token: string | null) {
  const headers = (extra?: HeadersInit): HeadersInit => ({
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  });

  return {
    login: (username: string, password: string) =>
      fetch(url("/api/v1/auth/login"), {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ username, password }),
      }).then((r) => parse<{ token: string; user: User }>(r)),

    me: () =>
      fetch(url("/api/v1/auth/me"), { headers: headers() }).then((r) => parse<User>(r)),

    districts: (lima = true) =>
      fetch(url(`/api/v1/districts?lima=${lima ? "1" : "0"}`), { headers: headers() }).then(
        (r) => parse<{ count: number; items: District[]; years: { min: number; max: number } }>(r),
      ),

    district: (ubigeo: number) =>
      fetch(url(`/api/v1/districts/${ubigeo}`), { headers: headers() }).then((r) =>
        parse<{
          ubigeo: number;
          distrito: string;
          total: number;
          avg_monthly: number;
          months: number;
          class_share: Record<string, number>;
          top_class?: string;
          top_share?: number;
        }>(r),
      ),

    units: () =>
      fetch(url("/api/v1/units"), { headers: headers() }).then((r) =>
        parse<{
          aviso: string;
          unidades: Array<{
            id: string;
            nombre: string;
            tipo: string;
            alcance: string;
            cobertura: string;
            nota?: string;
            distritos: number[];
          }>;
        }>(r),
      ),

    predict: (ubigeo: number, anio: number, mes: number) =>
      fetch(url("/api/v1/predict"), {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ ubigeo, anio, mes }),
      }).then((r) =>
        parse<{
          ubigeo: number;
          anio: number;
          mes: number;
          top_class: string;
          top_prob: number;
          probs: Record<string, number>;
          latency_ms: number;
          nodes: number;
          trees: number;
          cached: boolean;
        }>(r),
      ),

    nodes: () => fetch(url("/api/v1/nodes"), { headers: headers() }).then((r) => parse(r)),
    health: () => fetch(url("/health")).then((r) => parse(r)),
    train: (trees: number) =>
      fetch(url("/api/v1/train"), {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ trees }),
      }).then((r) => parse(r)),

    exportEncrypted: (body: {
      passphrase: string;
      anio: number;
      mes: number;
      lima_only: boolean;
    }) =>
      fetch(url("/api/v1/export"), {
        method: "POST",
        headers: headers(),
        body: JSON.stringify(body),
      }).then((r) =>
        parse<{
          format: string;
          alg: string;
          filename: string;
          bytes_plain: number;
          salt_b64: string;
          nonce_b64: string;
          cipher_b64: string;
        }>(r),
      ),

    audit: () =>
      fetch(url("/api/v1/audit"), { headers: headers() }).then((r) =>
        parse<{ items: unknown[] }>(r),
      ),
  };
}

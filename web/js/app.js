const API = '';
const TOKEN_KEY = 'pnp_sop_token';
const USER_KEY = 'pnp_sop_user';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

let state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  user: JSON.parse(localStorage.getItem(USER_KEY) || 'null'),
  districts: [],
  geojson: null,
  map: null,
  layer: null,
  youMarker: null,
  selected: null,
  here: null,
  watchId: null,
};

async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(API + path, { ...opts, headers });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  if (!res.ok) {
    const msg = data?.error || res.statusText || 'error';
    if (res.status === 401) logout(false);
    throw new Error(msg);
  }
  return data;
}

function saveSession(token, user) {
  state.token = token;
  state.user = user;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function logout(redirect = true) {
  state.token = '';
  state.user = null;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  if (state.watchId != null) navigator.geolocation.clearWatch(state.watchId);
  if (redirect) showLogin();
}

function isAdmin() {
  return state.user?.role === 'investigacion';
}

function showLogin() {
  $('#login-view').hidden = false;
  $('#app-view').hidden = true;
}

function showApp() {
  $('#login-view').hidden = true;
  $('#app-view').hidden = false;
  $('#who-name').textContent = state.user.name;
  $('#who-meta').textContent = `${state.user.unit} · @${state.user.username}`;
  const badge = $('#role-badge');
  badge.textContent = state.user.role;
  badge.className = `badge ${state.user.role}`;
  $$('[data-admin]').forEach((el) => {
    el.style.display = isAdmin() ? '' : 'none';
  });
}

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#login-error');
  err.hidden = true;
  try {
    const data = await api('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        username: $('#login-user').value.trim(),
        password: $('#login-pass').value,
      }),
    });
    saveSession(data.token, data.user);
    showApp();
    await bootApp();
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  }
});

$('#btn-logout').addEventListener('click', () => logout());

function refreshMapSize() {
  if (!state.map) return;
  requestAnimationFrame(() => {
    state.map.invalidateSize(true);
    setTimeout(() => state.map.invalidateSize(true), 120);
  });
}

$$('#nav-tabs button').forEach((btn) => {
  btn.addEventListener('click', () => {
    $$('#nav-tabs button').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    $$('.tab').forEach((t) => t.classList.remove('active'));
    $(`#tab-${btn.dataset.tab}`).classList.add('active');
    if (btn.dataset.tab === 'cluster') refreshCluster();
    if (btn.dataset.tab === 'audit') refreshAudit();
    if (btn.dataset.tab === 'mapa') refreshMapSize();
  });
});

setInterval(() => {
  const el = $('#clock');
  if (el) el.textContent = new Date().toLocaleString('es-PE', { hour12: false });
}, 1000);

function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = ((yi > lat) !== (yj > lat)) &&
      (lng < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInFeature(lng, lat, feature) {
  const g = feature.geometry;
  if (!g) return false;
  if (g.type === 'Polygon') return pointInRing(lng, lat, g.coordinates[0]);
  if (g.type === 'MultiPolygon') {
    return g.coordinates.some((poly) => pointInRing(lng, lat, poly[0]));
  }
  return false;
}

function locateDistrict(lat, lng) {
  if (!state.geojson) return null;
  for (const ft of state.geojson.features) {
    if (pointInFeature(lng, lat, ft)) return ft.properties;
  }
  return null;
}

function heatColor(total, max) {
  if (!max) return '#9eb7a8';
  const t = Math.min(1, total / max);
  const r = Math.round(80 + t * 140);
  const g = Math.round(140 - t * 70);
  const b = Math.round(90 - t * 40);
  return `rgb(${r},${g},${b})`;
}

async function initMap() {
  if (state.map) {
    refreshMapSize();
    return;
  }
  const el = $('#map');
  state.map = L.map(el, { zoomControl: true, attributionControl: true }).setView([-12.08, -77.02], 11);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap',
    maxZoom: 19,
  }).addTo(state.map);
  window.addEventListener('resize', refreshMapSize);

  const [geo, dists] = await Promise.all([
    fetch('data/lima-distritos.geojson').then((r) => r.json()),
    api('/api/v1/districts?lima=1'),
  ]);
  state.geojson = geo;
  state.districts = dists.items || [];
  const byU = Object.fromEntries(state.districts.map((d) => [d.ubigeo, d]));
  const max = Math.max(1, ...state.districts.map((d) => d.total || 0));

  state.layer = L.geoJSON(geo, {
    style: (ft) => {
      const d = byU[ft.properties.ubigeo];
      return {
        color: '#0b3d2e',
        weight: 1,
        fillColor: heatColor(d?.total || 0, max),
        fillOpacity: 0.45,
      };
    },
    onEachFeature: (ft, layer) => {
      const d = byU[ft.properties.ubigeo];
      layer.bindTooltip(`${ft.properties.nombre}<br/>ubigeo ${ft.properties.ubigeo}`, { sticky: true });
      layer.on('click', () => selectDistrict(ft.properties.ubigeo, ft.properties.nombre, d));
    },
  }).addTo(state.map);

  fillUbigeoSelect();
  startGeo();
  refreshMapSize();
}

function fillUbigeoSelect() {
  const sel = $('#pred-ubigeo');
  sel.innerHTML = state.districts
    .slice()
    .sort((a, b) => a.distrito.localeCompare(b.distrito))
    .map((d) => `<option value="${d.ubigeo}">${d.distrito} (${d.ubigeo})</option>`)
    .join('');
  const now = new Date();
  $('#pred-anio').value = Math.min(now.getFullYear(), 2024);
  $('#pred-mes').value = now.getMonth() + 1;
  $('#export-anio').value = $('#pred-anio').value;
  $('#export-mes').value = $('#pred-mes').value;
}

async function selectDistrict(ubigeo, nombre, distMeta) {
  state.selected = { ubigeo, nombre };
  $('#district-card').hidden = false;
  $('#sel-name').textContent = nombre || distMeta?.distrito || 'Distrito';
  $('#sel-ubigeo').textContent = `UBIGEO ${ubigeo}`;
  const stats = $('#sel-stats');
  stats.innerHTML = '<dt>Cargando…</dt><dd></dd>';
  try {
    const d = await api(`/api/v1/districts/${ubigeo}`);
    const top = Object.entries(d.class_share || {}).sort((a, b) => b[1] - a[1])[0];
    stats.innerHTML = `
      <dt>Total histórico</dt><dd>${Number(d.total).toLocaleString('es-PE')}</dd>
      <dt>Prom. mensual</dt><dd>${d.avg_monthly?.toFixed?.(1) ?? d.avg_monthly}</dd>
      <dt>Meses</dt><dd>${d.months}</dd>
      <dt>Modalidad dominante</dt><dd>${top ? `${top[0]} (${(top[1] * 100).toFixed(1)}%)` : '—'}</dd>
    `;
  } catch (ex) {
    stats.innerHTML = `<dt>Error</dt><dd>${ex.message}</dd>`;
  }
  if (state.layer) {
    state.layer.eachLayer((layer) => {
      const u = layer.feature?.properties?.ubigeo;
      layer.setStyle({
        weight: u === ubigeo ? 3 : 1,
        color: u === ubigeo ? '#b8923e' : '#0b3d2e',
      });
    });
  }
}

function startGeo() {
  if (!navigator.geolocation) {
    $('#geo-status').textContent = 'GPS no disponible en este navegador.';
    return;
  }
  const apply = (pos) => {
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    const hit = locateDistrict(lat, lng);
    state.here = { lat, lng, accuracy, district: hit };
    $('#geo-status').textContent = hit
      ? `Dentro de ${hit.nombre} (±${Math.round(accuracy)} m)`
      : `Fuera de Lima Metropolitana (±${Math.round(accuracy)} m)`;
    $('#here-box').hidden = false;
    $('#here-name').textContent = hit?.nombre || 'Fuera de cobertura Lima';
    $('#here-ubigeo').textContent = hit ? `UBIGEO ${hit.ubigeo}` : '—';
    $('#here-coords').textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    $('#btn-predict-here').disabled = !hit;

    if (!state.youMarker) {
      state.youMarker = L.circleMarker([lat, lng], {
        radius: 8, color: '#1d4ed8', fillColor: '#3b82f6', fillOpacity: 0.9, weight: 2,
      }).addTo(state.map).bindPopup('Tu posición');
    } else {
      state.youMarker.setLatLng([lat, lng]);
    }
    if (hit) selectDistrict(hit.ubigeo, hit.nombre);
  };
  const fail = () => {
    $('#geo-status').textContent = 'No se pudo obtener GPS. Permite ubicación o usa el mapa.';
  };
  navigator.geolocation.getCurrentPosition(apply, fail, { enableHighAccuracy: true, timeout: 12000 });
  if (state.watchId == null) {
    state.watchId = navigator.geolocation.watchPosition(apply, fail, {
      enableHighAccuracy: true, maximumAge: 5000, timeout: 15000,
    });
  }
}

$('#btn-geo').addEventListener('click', startGeo);

async function runPredict(ubigeo, anio, mes) {
  const out = $('#pred-out');
  out.classList.remove('muted');
  out.innerHTML = 'Consultando cluster…';
  try {
    const r = await api('/api/v1/predict', {
      method: 'POST',
      body: JSON.stringify({ ubigeo: Number(ubigeo), anio: Number(anio), mes: Number(mes) }),
    });
    const probs = Object.entries(r.probs || {}).sort((a, b) => b[1] - a[1]);
    out.innerHTML = `
      <p><strong>${r.top_class}</strong> · ${(r.top_prob * 100).toFixed(1)}%</p>
      <p class="muted">${r.ubigeo} · ${r.anio}/${r.mes} · ${r.latency_ms?.toFixed?.(2) ?? r.latency_ms} ms · nodos ${r.nodes} · ${r.cached ? 'caché' : 'live'}</p>
      ${probs.map(([k, v]) => `
        <div>
          <div style="display:flex;justify-content:space-between"><span>${k}</span><span>${(v * 100).toFixed(1)}%</span></div>
          <div class="bar"><span style="width:${Math.max(2, v * 100)}%"></span></div>
        </div>`).join('')}
    `;
    $$('#nav-tabs button').find((b) => b.dataset.tab === 'pred')?.click();
  } catch (ex) {
    out.innerHTML = `<span class="error">${ex.message}</span>`;
  }
}

$('#btn-predict-here').addEventListener('click', () => {
  if (!state.here?.district) return;
  runPredict(state.here.district.ubigeo, $('#pred-anio').value, $('#pred-mes').value);
});
$('#btn-predict-sel').addEventListener('click', () => {
  if (!state.selected) return;
  runPredict(state.selected.ubigeo, $('#pred-anio').value, $('#pred-mes').value);
});
$('#pred-form').addEventListener('submit', (e) => {
  e.preventDefault();
  runPredict($('#pred-ubigeo').value, $('#pred-anio').value, $('#pred-mes').value);
});

async function loadUnits() {
  const data = await api('/api/v1/units');
  $('#units-list').innerHTML = (data.unidades || []).map((u) => `
    <article class="unit">
      <span class="tipo">${u.tipo} · ${u.alcance}</span>
      <strong>${u.nombre}</strong>
      <span>${u.cobertura}</span>
      ${u.nota ? `<span class="muted">${u.nota}</span>` : ''}
      ${u.distritos?.length ? `<span class="mono">ubigeos: ${u.distritos.join(', ')}</span>` : ''}
    </article>
  `).join('');
}

async function refreshCluster() {
  try {
    const [h, n] = await Promise.all([api('/health'), api('/api/v1/nodes')]);
    $('#health-out').textContent = JSON.stringify(h, null, 2);
    $('#nodes-out').textContent = JSON.stringify(n, null, 2);
  } catch (ex) {
    $('#health-out').textContent = ex.message;
  }
}

$('#train-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#train-out').textContent = 'Entrenando… esto puede demorar.';
  try {
    const data = await api('/api/v1/train', {
      method: 'POST',
      body: JSON.stringify({ trees: Number($('#train-trees').value) || 120 }),
    });
    $('#train-out').textContent = JSON.stringify(data, null, 2);
  } catch (ex) {
    $('#train-out').textContent = ex.message;
  }
});

$('#export-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('#export-msg');
  msg.textContent = 'Cifrando paquete…';
  try {
    const data = await api('/api/v1/export', {
      method: 'POST',
      body: JSON.stringify({
        passphrase: $('#export-pass').value,
        anio: Number($('#export-anio').value),
        mes: Number($('#export-mes').value),
        lima_only: $('#export-lima').checked,
      }),
    });
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = data.filename || 'pnp-export.pnpenc.json';
    a.click();
    URL.revokeObjectURL(a.href);
    msg.textContent = `Listo: ${data.filename} (${data.bytes_plain} bytes en claro → AES-256-GCM). Conserva la passphrase.`;
    $('#export-pass').value = '';
  } catch (ex) {
    msg.textContent = ex.message;
  }
});

async function refreshAudit() {
  try {
    const data = await api('/api/v1/audit');
    $('#audit-out').textContent = JSON.stringify(data.items || [], null, 2);
  } catch (ex) {
    $('#audit-out').textContent = ex.message;
  }
}

function startClusterWS() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const wsURL = `${proto}://${location.host}/ws`;
  let es = null;
  try {
    es = new WebSocket(wsURL);
  } catch {
    return;
  }
  const badge = document.getElementById('ws-live');
  es.onopen = () => {
    if (badge) {
      badge.hidden = false;
      badge.textContent = 'Cluster en vivo (WS)';
    }
  };
  es.onmessage = (ev) => {
    try {
      const msg = JSON.parse(ev.data);
      if (msg.type !== 'cluster_status') return;
      if (badge) {
        badge.hidden = false;
        badge.textContent = `WS · ${msg.nodes} nodos${msg.training ? ' · entrenando' : ''}`;
      }
      const pre = $('#nodes-out');
      if (pre && document.querySelector('#tab-cluster.active')) {
        pre.textContent = JSON.stringify(msg, null, 2);
      }
    } catch { /* ignore */ }
  };
  es.onclose = () => {
    if (badge) badge.textContent = 'WS desconectado · reintento…';
    setTimeout(startClusterWS, 4000);
  };
}

async function bootApp() {
  showApp();
  await initMap();
  await loadUnits();
  startClusterWS();
  if (isAdmin()) refreshCluster();
}

(async function boot() {
  if (!state.token || !state.user) {
    showLogin();
    return;
  }
  try {
    const me = await api('/api/v1/auth/me');
    state.user = { ...state.user, ...me };
    localStorage.setItem(USER_KEY, JSON.stringify(state.user));
    await bootApp();
  } catch {
    logout();
  }
})();

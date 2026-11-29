"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import MapGL, {
  GeolocateControl,
  Layer,
  Marker,
  NavigationControl,
  Source,
  type MapMouseEvent,
  type MapRef,
} from "react-map-gl/mapbox";
import type { Map as MapboxMap } from "mapbox-gl";
import { useAuth } from "@/lib/auth";
import type { District } from "@/lib/api";
import { heatColor, heatColorDim, locateDistrict, type DistrictProps } from "@/lib/geo";
import { formatShare, shortCrime } from "@/lib/crime";
import "mapbox-gl/dist/mapbox-gl.css";

type Here = {
  lat: number;
  lng: number;
  accuracy: number;
  district: DistrictProps | null;
};

type Props = {
  onSelect: (ubigeo: number, nombre: string) => void;
  selectedUbigeo: number | null;
  here: Here | null;
  onHere: (v: Here) => void;
  refreshGps: number;
  follow?: boolean;
};

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "";
const STYLE = "mapbox://styles/mapbox/dark-v11";
const SRC = "distritos";
const BUILDINGS_ID = "pnp-3d-buildings";
const RAISE_MS = 560;

function addBuildings3D(map: MapboxMap) {
  if (map.getLayer(BUILDINGS_ID)) return;
  const layers = map.getStyle()?.layers || [];
  const labelLayer = layers.find(
    (l) => l.type === "symbol" && (l.layout as { "text-field"?: unknown })?.["text-field"],
  )?.id;
  if (!map.getSource("composite")) return;

  map.addLayer(
    {
      id: BUILDINGS_ID,
      source: "composite",
      "source-layer": "building",
      filter: ["==", ["get", "extrude"], "true"],
      type: "fill-extrusion",
      minzoom: 14,
      paint: {
        "fill-extrusion-color": "#16352c",
        "fill-extrusion-height": [
          "interpolate",
          ["linear"],
          ["zoom"],
          14,
          0,
          14.6,
          ["get", "height"],
        ],
        "fill-extrusion-base": [
          "interpolate",
          ["linear"],
          ["zoom"],
          14,
          0,
          14.6,
          ["get", "min_height"],
        ],
        "fill-extrusion-opacity": 0.4,
      },
    },
    labelLayer,
  );
}

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

export function MapView({
  onSelect,
  selectedUbigeo,
  here,
  onHere,
  refreshGps,
  follow = true,
}: Props) {
  const { client } = useAuth();
  const [geojson, setGeojson] = useState<GeoJSON.FeatureCollection | null>(null);
  const [districts, setDistricts] = useState<District[]>([]);
  const mapRef = useRef<MapRef | null>(null);
  const hoverIdRef = useRef<number | string | null>(null);
  const [hoverTip, setHoverTip] = useState<{ name: string; crime: string } | null>(null);
  const followRef = useRef(follow);
  followRef.current = follow;

  const heightById = useRef<Map<number | string, number>>(new Map());
  const raiseNow = useRef<Map<number | string, number>>(new Map());
  const animRaf = useRef<Map<number | string, number>>(new Map());
  const selectedRef = useRef(selectedUbigeo);
  selectedRef.current = selectedUbigeo;

  useEffect(() => {
    Promise.all([
      fetch(`/data/lima-distritos.geojson?v=2`).then((r) => r.json()),
      client.districts(true),
    ]).then(([geo, dist]) => {
      setGeojson(geo);
      setDistricts(dist.items || []);
    });
  }, [client]);

  useEffect(() => {
    if (!geojson || !navigator.geolocation) return;

    const apply = (pos: GeolocationPosition) => {
      const { latitude: lat, longitude: lng, accuracy } = pos.coords;
      const district = locateDistrict(lat, lng, geojson);
      // Solo actualiza GPS; no pisa la selección manual del mapa
      onHere({ lat, lng, accuracy, district });

      const map = mapRef.current;
      if (map && followRef.current) {
        map.easeTo({
          center: [lng, lat],
          zoom: Math.max(map.getZoom(), 13.5),
          pitch: Math.max(map.getPitch(), 28),
          duration: 800,
        });
      }
    };

    const fail = () => undefined;
    navigator.geolocation.getCurrentPosition(apply, fail, {
      enableHighAccuracy: true,
      timeout: 15000,
    });
    const id = navigator.geolocation.watchPosition(apply, fail, {
      enableHighAccuracy: true,
      maximumAge: 2000,
      timeout: 20000,
    });
    return () => navigator.geolocation.clearWatch(id);
  }, [geojson, refreshGps, onHere]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t = setTimeout(() => map.resize(), 80);
    const onResize = () => map.resize();
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const byU = useMemo(
    () => Object.fromEntries(districts.map((d) => [d.ubigeo, d])),
    [districts],
  );
  const max = useMemo(
    () => Math.max(1, ...districts.map((d) => d.total || 0)),
    [districts],
  );

  const colored = useMemo(() => {
    if (!geojson) return null;
    const nextHeights = new Map<number | string, number>();
    const fc = {
      type: "FeatureCollection",
      features: geojson.features.map((ft) => {
        const u = (ft.properties as DistrictProps).ubigeo;
        const d = byU[u];
        const t = Math.min(1, (d?.total || 0) / max);
        const height = 80 + Math.round(t * 1400);
        nextHeights.set(u, height);
        return {
          ...ft,
          id: u,
          properties: {
            ...ft.properties,
            fill_dim: heatColorDim(d?.total || 0, max),
            fill_hot: heatColor(d?.total || 0, max),
            selected: u === selectedUbigeo ? 1 : 0,
            label: (ft.properties as DistrictProps).nombre,
            top_class: d?.top_class || "",
            top_share: d?.top_share || 0,
            tip_crime: d?.top_class
              ? `${shortCrime(d.top_class)} (${formatShare(d.top_share || 0)})`
              : "",
            height,
          },
        };
      }),
    } as GeoJSON.FeatureCollection;
    heightById.current = nextHeights;
    return fc;
  }, [geojson, byU, max, selectedUbigeo]);

  const animateRaise = useCallback((id: number | string, target: number) => {
    const map = mapRef.current?.getMap?.();
    if (!map) return;

    const prev = animRaf.current.get(id);
    if (prev != null) cancelAnimationFrame(prev);

    const from = raiseNow.current.get(id) ?? 0;
    if (Math.abs(from - target) < 0.5) {
      raiseNow.current.set(id, target);
      try {
        map.setFeatureState({ source: SRC, id }, { raise: target });
      } catch {
        /* ignore */
      }
      return;
    }

    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / RAISE_MS);
      const h = from + (target - from) * easeOutCubic(p);
      raiseNow.current.set(id, h);
      try {
        map.setFeatureState({ source: SRC, id }, { raise: h });
      } catch {
        /* ignore */
      }
      if (p < 1) {
        animRaf.current.set(id, requestAnimationFrame(step));
      } else {
        animRaf.current.delete(id);
        raiseNow.current.set(id, target);
      }
    };
    animRaf.current.set(id, requestAnimationFrame(step));
  }, []);

  const clearHover = useCallback(() => {
    const map = mapRef.current?.getMap?.();
    const id = hoverIdRef.current;
    if (map && id != null) {
      try {
        map.setFeatureState({ source: SRC, id }, { hover: false });
      } catch {
        /* ignore */
      }
      const keep = selectedRef.current != null && Number(id) === selectedRef.current;
      if (!keep) animateRaise(id, 0);
    }
    hoverIdRef.current = null;
    setHoverTip(null);
  }, [animateRaise]);

  const onClick = useCallback(
    (e: MapMouseEvent) => {
      const f = e.features?.[0];
      if (!f?.properties) return;
      const ubigeo = Number(f.properties.ubigeo);
      const nombre = String(f.properties.nombre || "");
      if (ubigeo) onSelect(ubigeo, nombre);
    },
    [onSelect],
  );

  const onMove = useCallback(
    (e: MapMouseEvent) => {
      const map = e.target;
      const f = e.features?.[0];
      if (!f || f.id == null) {
        clearHover();
        e.target.getCanvas().style.cursor = "";
        return;
      }
      e.target.getCanvas().style.cursor = "pointer";
      const id = f.id as number | string;
      if (hoverIdRef.current !== id) {
        if (hoverIdRef.current != null) {
          const prev = hoverIdRef.current;
          try {
            map.setFeatureState({ source: SRC, id: prev }, { hover: false });
          } catch {
            /* ignore */
          }
          const keep =
            selectedRef.current != null && Number(prev) === selectedRef.current;
          if (!keep) animateRaise(prev, 0);
        }
        hoverIdRef.current = id;
        try {
          map.setFeatureState({ source: SRC, id }, { hover: true });
        } catch {
          /* ignore */
        }
        const target = heightById.current.get(id) ?? 200;
        animateRaise(id, target);
      }
      const name = f.properties?.nombre ? String(f.properties.nombre) : "";
      const crime = f.properties?.tip_crime ? String(f.properties.tip_crime) : "";
      setHoverTip(name ? { name, crime } : null);
    },
    [clearHover, animateRaise],
  );

  // Al cambiar selección: levantar el nuevo y bajar el anterior (si no hay hover)
  const prevSelected = useRef<number | null>(null);
  useEffect(() => {
    const map = mapRef.current?.getMap?.();
    if (!map || !colored) return;

    const prev = prevSelected.current;
    const next = selectedUbigeo;
    prevSelected.current = next;

    if (prev != null && prev !== next) {
      const hovering = hoverIdRef.current != null && Number(hoverIdRef.current) === prev;
      if (!hovering) animateRaise(prev, 0);
    }
    if (next != null) {
      const target = heightById.current.get(next) ?? 200;
      animateRaise(next, target);
    }
  }, [selectedUbigeo, colored, animateRaise]);

  const onLoad = useCallback(() => {
    const map = mapRef.current?.getMap?.();
    if (!map) return;
    const ready = () => {
      addBuildings3D(map);
      try {
        map.setFog({
          color: "rgb(6, 14, 12)",
          "high-color": "rgb(14, 40, 32)",
          "horizon-blend": 0.1,
          "space-color": "rgb(2, 8, 6)",
          "star-intensity": 0.12,
        });
      } catch {
        /* ignore */
      }
      if (selectedRef.current != null) {
        const target = heightById.current.get(selectedRef.current) ?? 200;
        animateRaise(selectedRef.current, target);
      }
    };
    if (map.isStyleLoaded()) ready();
    else map.once("style.load", ready);
  }, [animateRaise]);

  useEffect(() => {
    return () => {
      animRaf.current.forEach((id) => cancelAnimationFrame(id));
      animRaf.current.clear();
    };
  }, []);

  if (!TOKEN) {
    return (
      <div className="map-wrap map-missing-token">
        <p>
          Falta el token de Mapbox. Define <code>NEXT_PUBLIC_MAPBOX_TOKEN</code> en{" "}
          <code>.env.local</code>.
        </p>
      </div>
    );
  }

  return (
    <div className="map-wrap tactical">
      <MapGL
        ref={mapRef}
        mapboxAccessToken={TOKEN}
        initialViewState={{
          longitude: -77.03,
          latitude: -12.08,
          zoom: 11,
          pitch: 28,
          bearing: -10,
        }}
        mapStyle={STYLE}
        style={{ width: "100%", height: "100%" }}
        antialias
        maxPitch={60}
        dragRotate
        pitchWithRotate
        interactiveLayerIds={["distritos-fill", "distritos-extrude"]}
        onLoad={onLoad}
        onClick={onClick}
        onMouseMove={onMove}
        onMouseLeave={clearHover}
      >
        <NavigationControl position="top-left" showCompass visualizePitch />
        <GeolocateControl
          position="top-left"
          trackUserLocation
          showAccuracyCircle
          showUserLocation
          positionOptions={{ enableHighAccuracy: true }}
        />

        {colored ? (
          <Source id={SRC} type="geojson" data={colored} promoteId="ubigeo">
            {/* Base casi invisible: deja ver calles */}
            <Layer
              id="distritos-fill"
              type="fill"
              paint={{
                "fill-color": [
                  "case",
                  ["boolean", ["feature-state", "hover"], false],
                  ["get", "fill_hot"],
                  ["==", ["get", "selected"], 1],
                  ["get", "fill_hot"],
                  ["get", "fill_dim"],
                ],
                "fill-opacity": [
                  "case",
                  ["boolean", ["feature-state", "hover"], false],
                  0.32,
                  ["==", ["get", "selected"], 1],
                  0.26,
                  0.04,
                ],
              }}
            />
            {/* Extrusión animada vía feature-state raise */}
            <Layer
              id="distritos-extrude"
              type="fill-extrusion"
              paint={{
                "fill-extrusion-opacity": 0.48,
                "fill-extrusion-color": [
                  "case",
                  ["boolean", ["feature-state", "hover"], false],
                  ["get", "fill_hot"],
                  ["==", ["get", "selected"], 1],
                  ["get", "fill_hot"],
                  ["get", "fill_dim"],
                ],
                "fill-extrusion-height": [
                  "coalesce",
                  ["feature-state", "raise"],
                  0,
                ],
                "fill-extrusion-base": 0,
                "fill-extrusion-vertical-gradient": true,
              }}
            />
            <Layer
              id="distritos-line"
              type="line"
              paint={{
                "line-color": [
                  "case",
                  ["boolean", ["feature-state", "hover"], false],
                  "#d3af36",
                  ["==", ["get", "selected"], 1],
                  "#f0d78c",
                  "#5a8f74",
                ],
                "line-width": [
                  "case",
                  ["boolean", ["feature-state", "hover"], false],
                  2.4,
                  ["==", ["get", "selected"], 1],
                  2,
                  1,
                ],
                "line-opacity": 0.85,
              }}
            />
            <Layer
              id="distritos-label"
              type="symbol"
              layout={{
                "text-field": ["get", "label"],
                "text-size": 11,
                "text-font": ["Open Sans Semibold", "Arial Unicode MS Bold"],
                "text-max-width": 8,
                "text-allow-overlap": false,
                "text-pitch-alignment": "viewport",
              }}
              paint={{
                "text-color": "#e8fff2",
                "text-halo-color": "#06241a",
                "text-halo-width": 1.25,
              }}
              minzoom={11.5}
            />
          </Source>
        ) : null}

        {here ? (
          <Marker longitude={here.lng} latitude={here.lat} anchor="center">
            <div className="gps-pulse" title="Tu ubicación">
              <span className="gps-pulse-ring" />
              <span className="gps-pulse-dot" />
            </div>
          </Marker>
        ) : null}
      </MapGL>
      {hoverTip ? (
        <div className="map-tooltip">
          <strong>{hoverTip.name}</strong>
          {hoverTip.crime ? <span className="map-tooltip-crime">{hoverTip.crime}</span> : null}
        </div>
      ) : null}
      <div className="map-badge">Vista 3D · Lima</div>
      <div className="map-hint">Ctrl + arrastrar para inclinar</div>
    </div>
  );
}

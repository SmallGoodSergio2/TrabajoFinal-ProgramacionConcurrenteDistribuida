"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import MapGL, { Layer, Source, type MapRef } from "react-map-gl/mapbox";
import type { DistrictProps } from "@/lib/geo";
import "mapbox-gl/dist/mapbox-gl.css";

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "";
const STYLE = "mapbox://styles/mapbox/dark-v11";

type Props = {
  ubigeo: number | null;
  nombre?: string;
};

function bboxOf(feature: GeoJSON.Feature): [number, number, number, number] | null {
  const g = feature.geometry;
  if (!g) return null;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  const walk = (coords: number[] | number[][] | number[][][]) => {
    if (typeof coords[0] === "number") {
      const c = coords as number[];
      minX = Math.min(minX, c[0]);
      minY = Math.min(minY, c[1]);
      maxX = Math.max(maxX, c[0]);
      maxY = Math.max(maxY, c[1]);
      return;
    }
    for (const x of coords as (number[] | number[][])[]) walk(x as number[] | number[][]);
  };
  if (g.type === "Polygon" || g.type === "MultiPolygon") walk(g.coordinates as number[][][]);
  if (!Number.isFinite(minX)) return null;
  return [minX, minY, maxX, maxY];
}

export function PredictDistrictMap({ ubigeo, nombre }: Props) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapRef | null>(null);
  const [geojson, setGeojson] = useState<GeoJSON.FeatureCollection | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    fetch(`/data/lima-distritos.geojson?v=2`)
      .then((r) => r.json())
      .then(setGeojson)
      .catch(() => setGeojson(null));
  }, []);

  const feature = useMemo(() => {
    if (!geojson || ubigeo == null) return null;
    return (
      geojson.features.find((f) => Number((f.properties as DistrictProps)?.ubigeo) === ubigeo) ||
      null
    );
  }, [geojson, ubigeo]);

  const slice = useMemo(() => {
    if (!feature) return null;
    return {
      type: "FeatureCollection",
      features: [{ ...feature, id: ubigeo }],
    } as GeoJSON.FeatureCollection;
  }, [feature, ubigeo]);

  const fit = useCallback(() => {
    const map = mapRef.current;
    if (!map || !feature) return;
    const b = bboxOf(feature);
    if (!b) return;
    map.resize();
    map.fitBounds(
      [
        [b[0], b[1]],
        [b[2], b[3]],
      ],
      { padding: 48, duration: 650, pitch: 24, bearing: -6, maxZoom: 12.2 },
    );
  }, [feature]);

  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(fit, 60);
    return () => clearTimeout(t);
  }, [ready, fit, ubigeo]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const map = mapRef.current;
      if (!map) return;
      map.resize();
      fit();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);

  if (!TOKEN) {
    return (
      <div className="pred-map missing">
        <p className="muted tiny">Sin token Mapbox</p>
      </div>
    );
  }

  return (
    <div className="pred-map" ref={wrapRef}>
      <MapGL
        ref={mapRef}
        mapboxAccessToken={TOKEN}
        initialViewState={{
          longitude: -76.95,
          latitude: -12.05,
          zoom: 10.5,
          pitch: 24,
          bearing: -6,
        }}
        mapStyle={STYLE}
        style={{ width: "100%", height: "100%", position: "absolute", inset: 0 }}
        attributionControl={false}
        reuseMaps
        onLoad={() => {
          setReady(true);
          mapRef.current?.resize();
          fit();
        }}
        interactive={false}
        dragPan={false}
        scrollZoom={false}
        doubleClickZoom={false}
      >
        {slice ? (
          <Source id="pred-dist" type="geojson" data={slice} promoteId="ubigeo">
            <Layer
              id="pred-fill"
              type="fill"
              paint={{
                "fill-color": "#d3af36",
                "fill-opacity": 0.38,
              }}
            />
            <Layer
              id="pred-line"
              type="line"
              paint={{
                "line-color": "#f0d78c",
                "line-width": 2.4,
              }}
            />
            <Layer
              id="pred-extrude"
              type="fill-extrusion"
              paint={{
                "fill-extrusion-color": "#1a6b4f",
                "fill-extrusion-height": 380,
                "fill-extrusion-opacity": 0.5,
                "fill-extrusion-vertical-gradient": true,
              }}
            />
          </Source>
        ) : null}
      </MapGL>
      <div className="pred-map-label">
        {nombre || (ubigeo ? `Ubigeo ${ubigeo}` : "Selecciona un distrito")}
      </div>
    </div>
  );
}

"use client"

import { useEffect, useRef, useState } from "react"

declare global {
  interface Window {
    maplibregl: any
  }
}

const MAP_STYLE = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap",
      crossOrigin: "anonymous",
    },
  },
  layers: [{ id: "osm-tiles", type: "raster", source: "osm" }],
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
const API_URL = `${API_BASE}/api/conditions`

export default function MapPage() {
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<any>(null)
  const [data, setData] = useState<any[]>([])
  const [error, setError] = useState<string | null>(null)
  const [selectedHour, setSelectedHour] = useState(0)

  useEffect(() => {
    fetch(`${API_URL}?hours=24`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((json) => {
        if (json.success && json.conditions) {
          setData(json.conditions)
        } else {
          setError("Respuesta inesperada del backend")
        }
      })
      .catch((err) => {
        setError(err.message)
      })
  }, [])

  useEffect(() => {
    if (!mapContainerRef.current) return
    if (mapRef.current) return
    if (!data || data.length === 0) return

    const map = new window.maplibregl.Map({
      container: mapContainerRef.current,
      style: MAP_STYLE,
      center: [0, 39.7],
      zoom: 6,
      maxZoom: 18,
      attributionControl: false,
    })

    map.addControl(new window.maplibregl.NavigationControl(), "top-left")

    map.on("load", () => {
      if (data.length > 0) {
        addSemaforoLayer(map, data, selectedHour)
      }
      mapRef.current = map
    })
  }, [data])

  useEffect(() => {
    if (!mapRef.current || !mapRef.current.loaded() || data.length === 0) return
    updateSemaforoLayer(mapRef.current, data, selectedHour)
  }, [selectedHour, data])

  function buildFeatures(conditions: any[], hourIdx: number) {
    return conditions.map((point: any) => {
      const hourData = point.classified_hours[hourIdx]
      const worstNivel = hourData?.nivel || "verde"
      const worstRazones = hourData?.razones || []
      const color = worstNivel === "rojo" ? "#ef4444" : worstNivel === "amarillo" ? "#f59e0b" : "#22c55e"
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [point.longitude, point.latitude] },
        properties: {
          worst_nivel: worstNivel,
          color,
          razones: worstRazones.slice(0, 2).join(". "),
          wave_height: hourData?.clasificacion?.wave_height_m ?? 0,
          wave_period: hourData?.clasificacion?.wave_period_s ?? 0,
        },
      }
    })
  }

  function addSemaforoLayer(map: any, conditions: any[], hourIdx: number) {
    const features = buildFeatures(conditions, hourIdx)
    map.addSource("semaforo-source", {
      type: "geojson",
      data: { type: "FeatureCollection", features },
    })
    map.addLayer({
      id: "semaforo-layer",
      type: "circle",
      source: "semaforo-source",
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 2, 4, 6, 8, 10, 12],
      "circle-color": ["get", "color"],
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 1.5,
      "circle-opacity": 0.9,
    })
    map.on("click", "semaforo-layer", (e: any) => {
      if (e.features && e.features[0]) {
        const props = e.features[0].properties
        new window.maplibregl.Popup({ closeButton: true, closeOnClick: true })
          .setLngLat(e.features[0].geometry.coordinates)
          .setHTML(`<strong>${props.worst_nivel.toUpperCase()}</strong><br>Oleaje: ${props.wave_height}m<br>Período: ${props.wave_period}s<br><small>${props.razones}</small>`)
          .addTo(map)
      }
    })
    map.on("mouseenter", "semaforo-layer", () => { map.getCanvas().style.cursor = "pointer" })
    map.on("mouseleave", "semaforo-layer", () => { map.getCanvas().style.cursor = "" })
  }

  function updateSemaforoLayer(map: any, conditions: any[], hourIdx: number) {
    const features = buildFeatures(conditions, hourIdx)
    const source = map.getSource("semaforo-source")
    if (source) { (source as any).setData({ type: "FeatureCollection", features }) }
  }

  return (
    <div style={{ width: "100vw", height: "100vh", position: "relative" }}>
      <div ref={mapContainerRef} id="map-container" style={{ width: "100%", height: "100%", position: "absolute", top: 0, left: 0 }} />
      <div style={{ position: "absolute", top: 10, left: 10, background: "rgba(0,0,0,0.7)", color: "#fff", padding: "8px 16px", borderRadius: 8, zIndex: 10, fontSize: 14 }}>
        PaddleRadar — Hora {selectedHour} de {data[0]?.classified_hours.length || 0}
        <br />
        {error ? (
          <span style={{ color: "#ef4444", fontWeight: "bold" }}>Error API: {error}</span>
        ) : (
          <span style={{ color: data[0]?.classified_hours[selectedHour]?.nivel === "rojo" ? "#ef4444" : data[0]?.classified_hours[selectedHour]?.nivel === "amarillo" ? "#f59e0b" : "#22c55e", fontWeight: "bold" }}>
            {data[0]?.classified_hours[selectedHour]?.nivel?.toUpperCase() || "CARGANDO..."}
          </span>
        )}
      </div>
      <div style={{ position: "absolute", bottom: 20, left: "50%", transform: "translateX(-50%)", background: "rgba(0,0,0,0.7)", color: "#fff", padding: "8px 20px", borderRadius: 8, zIndex: 10, display: "flex", alignItems: "center", gap: 12 }}>
        <label>Hora:</label>
        <input type="range" min={0} max={Math.max(0, (data[0]?.classified_hours.length || 1) - 1)} value={selectedHour} onChange={(e) => setSelectedHour(parseInt(e.target.value))} style={{ width: 300 }} />
        <span>{selectedHour}</span>
      </div>
    </div>
  )
}
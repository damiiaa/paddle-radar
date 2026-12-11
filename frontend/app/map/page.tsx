"use client"

import { useEffect, useState, useRef } from "react"
import MapLibreGL from "maplibre-gl"
import "maplibre-gl/dist/maplibre-gl.css"

const API_URL = "http://localhost:8000/api/conditions"

const MAP_STYLE = "https://{s}.basemases.cartocdn.com/dark_all/{z}/{x}/{y}.png"

interface HourData {
  nivel: string
  razones: string[]
  clasificacion: {
    wave_height_m: number | null
    wave_period_s: number | null
    wind_speed_kmh: number | null
  }
  hora: string
}

interface ConditionPoint {
  latitude: number
  longitude: number
  classified_hours: HourData[]
}

export default function MapPage() {
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapRef = useState<MapLibreGL | null>(null)
  const [data, setData] = useState<ConditionPoint[]>([])
  const [isLoading, setIsLoading] = useState(true)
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
        setIsLoading(false)
      })
      .catch((err) => {
        setError(err.message)
        setIsLoading(false)
      })
  }, [])

  useEffect(() => {
    if (!mapContainerRef.current || data.length === 0 || isLoading) return

    const map = new MapLibreGL({
      container: mapContainerRef.current,
      style: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
      center: [0, 39.7],
      zoom: 6,
    })

    map.on("load", () => {
      addSemaforoLayer(map, data, selectedHour)
    })
  }, [data.length > 0 && !isLoading])

  function addSemaforoLayer(map: MapLibreGL, conditions: ConditionPoint[], hourIdx: number) {
    const features = conditions.map((point) => {
      const hourData = point.classified_hours[hourIdx]
      const worstNivel = hourData?.nivel || "verde"
      const worstRazones = hourData?.razones || []
      const severityOrder: Record<string, number> = { verde: 0, amarillo: 1, rojo: 2 }

      return {
        type: "Feature" as const,
        geometry: {
          type: "Point" as const,
          coordinates: [point.longitude, point.latitude],
        },
        properties: {
          worst_nivel: worstNivel,
          color: worstNivel === "rojo" ? "#ef4444" : worstNivel === "amarillo" ? "#f59e0b" : "#22c55e",
          razones: worstRazones.slice(0, 2).join(". "),
          wave_height: hourData?.clasificacion.wave_height_m ?? 0,
          wave_period: hourData?.clasificacion.wave_period_s ?? 0,
        },
      }
    })

    const sourceId = "semaforo-source"
    const layerId = "semaforo-layer"

    if (map.getSource(sourceId)) {
      ;(map.getSource(sourceId) as any).setData({
        type: "FeatureCollection",
        features,
      })
    } else {
      map.addSource(sourceId, {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features,
        },
      })

      map.addLayer({
        id: layerId,
        type: "circle",
        source: sourceId,
        "circle-radius": 8,
        "circle-color": ["get", "color"],
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 1.5,
        "circle-opacity": 0.85,
      })

      map.on("click", layerId, (e: any) => {
        const props = e.features[0].properties
        new (MapLibreGL as any).Popup({ closeButton: true })
          .setLngLat(e.features[0].geometry.coordinates)
          .setHTML(
            `<strong>${props.worst_nivel.toUpperCase()}</strong><br>` +
            `Oleaje: ${props.wave_height}m<br>` +
            `Período: ${props.wave_period}s<br>` +
            `<small>${props.razones}</small>`
          )
          .addTo(map)
      })

      map.on("mouseenter", layerId, () => {
        map.getCanvas().style.cursor = "pointer"
      })
      map.on("mouseleave", layerId, () => {
        map.getCanvas().style.cursor = ""
      })
    }
  }

  if (isLoading) {
    return (
      <div style={{ padding: 20 }}>
        <h2>PaddleRadar - Cargando mapa</h2>
        <p>Obteniendo datos del semáforo costero...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div style={{ padding: 20 }}>
        <h2>Error</h2>
        <p>{error}</p>
        <p>Verifica que el backend esté en http://localhost:8000</p>
      </div>
    )
  }

  return (
    <div style={{ width: "100vw", height: "100vh", position: "relative" }}>
      <div ref={mapContainerRef} style={{ width: "100%", height: "100%" }} />
      <div style={{
        position: "absolute", top: 10, left: 10, background: "rgba(0,0,0,0.7)",
        color: "#fff", padding: "8px 16px", borderRadius: 8, zIndex: 10,
        fontSize: 14,
      }}>
        PaddleRadar — Hora {selectedHour} de {data[0]?.classified_hours.length || 0}
        <br />
        <span style={{ color: data[0]?.classified_hours[selectedHour]?.nivel === "rojo" ? "#ef4444" : data[0]?.classified_hours[selectedHour]?.nivel === "amarillo" ? "#f59e0b" : "#22c55e" }}>
          {data[0]?.classified_hours[selectedHour]?.nivel.toUpperCase()}
        </span>
      </div>
      <div style={{
        position: "absolute", bottom: 20, left: "50%", transform: "translateX(-50%)",
        background: "rgba(0,0,0,0.7)", color: "#fff", padding: "8px 20px",
        borderRadius: 8, zIndex: 10, display: "flex", alignItems: "center", gap: 12,
      }}>
        <label>Hora:</label>
        <input
          type="range"
          min={0}
          max={Math.max(0, (data[0]?.classified_hours.length || 1) - 1)}
          value={selectedHour}
          onChange={(e) => setSelectedHour(parseInt(e.target.value))}
          style={{ width: 300 }}
        />
        <span>{selectedHour}</span>
      </div>
    </div>
  )
}
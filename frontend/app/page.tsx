"use client"

import { useEffect, useMemo, useRef, useState } from "react"

declare global {
  interface Window {
    maplibregl: any
  }
}

type SemaforoNivel = "verde" | "amarillo" | "rojo"
type RegionKey = "all" | "es" | "baleares" | "canarias" | "it"

interface ClasificacionMetrics {
  wave_height_m: number | null
  wave_period_s: number | null
  wind_speed_kmh: number | null
  wind_direction: number | null
  wind_gusts_kmh: number | null
  coast_normal_deg: number | null
  v_off_kmh: number | null
  peralte_S: number | null
  sea_surface_temperature_c: number | null
}

interface ClassifiedHour {
  nivel: SemaforoNivel
  razones: string[]
  rama_a: SemaforoNivel
  rama_b: SemaforoNivel
  rama_c: SemaforoNivel
  hora: string
  clasificacion: ClasificacionMetrics
}

interface ConditionPoint {
  id: string
  name: string
  region: string
  country: string
  coast_normal_deg: number | null
  latitude: number
  longitude: number
  timezone: string
  classified_hours: ClassifiedHour[]
}

interface RegionConfig {
  key: RegionKey
  label: string
  center: [number, number]
  zoom: number
  emergency: string
}

const REGIONS: RegionConfig[] = [
  { key: "all", label: "Todos (ES + IT)", center: [3.2, 39.2], zoom: 4.5, emergency: "112 / 118" },
  { key: "es", label: "España 🇪🇸", center: [-3.5, 40.0], zoom: 5.3, emergency: "112" },
  { key: "baleares", label: "Baleares 🏝️", center: [2.9, 39.55], zoom: 7.8, emergency: "112" },
  { key: "canarias", label: "Canarias 🌋", center: [-15.2, 28.45], zoom: 7.3, emergency: "112" },
  { key: "it", label: "Italia 🇮🇹", center: [12.4, 41.1], zoom: 5.4, emergency: "118" },
]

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

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "").trim()

const NIVEL_COLORS: Record<SemaforoNivel, string> = {
  verde: "#22c55e",
  amarillo: "#f59e0b",
  rojo: "#ef4444",
}

const NIVEL_BADGE_CLASS: Record<SemaforoNivel, string> = {
  verde: "bg-green-500/20 text-green-300 border-green-500/40",
  amarillo: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  rojo: "bg-red-500/20 text-red-300 border-red-500/40",
}

function classifySemaforoClient(
  waveHeight: number,
  wavePeriod: number | null,
  windSpeed: number,
  windDirection: number | null,
  coastNormalDeg: number | null,
  windGusts: number | null,
  sst: number | null
): HourClassification {
  const order: SemaforoNivel[] = ["verde", "amarillo", "rojo"]
  const worst = (...levels: SemaforoNivel[]): SemaforoNivel =>
    levels.reduce((acc, cur) => (order.indexOf(cur) > order.indexOf(acc) ? cur : acc), "verde")

  let vOff = 0
  if (coastNormalDeg !== null && windDirection !== null && windSpeed > 0) {
    const blowTo = (windDirection + 180) % 360
    const diffRad = ((blowTo - coastNormalDeg) * Math.PI) / 180
    vOff = Math.max(0, windSpeed * Math.cos(diffRad))
  }

  let ramaA: SemaforoNivel = "verde"
  if (vOff > 15 || windSpeed > 28) ramaA = "rojo"
  else if (vOff > 5 || windSpeed > 18) ramaA = "amarillo"

  let ramaB: SemaforoNivel = "verde"
  if (waveHeight > 1.2) ramaB = "rojo"
  else if (waveHeight > 0.6) ramaB = "amarillo"

  let steepness: number | null = null
  let ramaC: SemaforoNivel = "verde"
  if (waveHeight > 0.3 && wavePeriod !== null && wavePeriod > 0) {
    steepness = waveHeight / (1.56 * wavePeriod * wavePeriod)
    if (steepness > 0.08) ramaC = "rojo"
    else if (steepness > 0.04) ramaC = "amarillo"
  }

  const nivel = worst(ramaA, ramaB, ramaC)
  const razones: string[] = []
  if (ramaA !== "verde") razones.push(`RamaA-viento:${ramaA}`)
  if (ramaB !== "verde") razones.push(`RamaB-oleaje:${ramaB}`)
  if (ramaC !== "verde") razones.push(`RamaC-peralte:${ramaC}`)

  return {
    hora: "",
    nivel,
    razones,
    rama_a: ramaA,
    rama_b: ramaB,
    rama_c: ramaC,
    clasificacion: {
      wave_height_m: Math.round(waveHeight * 100) / 100,
      wave_period_s: wavePeriod !== null ? Math.round(wavePeriod * 10) / 10 : null,
      wind_speed_kmh: Math.round(windSpeed * 10) / 10,
      wind_direction: windDirection !== null ? Math.round(windDirection * 10) / 10 : null,
      wind_gusts_kmh: windGusts !== null ? Math.round(windGusts * 10) / 10 : null,
      coast_normal_deg: coastNormalDeg,
      v_off_kmh: Math.round(vOff * 100) / 100,
      peralte_S: steepness !== null ? Math.round(steepness * 1000) / 1000 : null,
      sea_surface_temperature_c: sst !== null ? Math.round(sst * 10) / 10 : null,
    },
  }
}

async function fetchServerlessData(): Promise<{ conditions: ConditionPoint[]; seaJson: any }> {
  const [pts, seaJson] = await Promise.all([
    fetch("/data/dense_grid_points.json").then((r) => {
      if (!r.ok) throw new Error(`Grid JSON HTTP ${r.status}`)
      return r.json()
    }),
    fetch("/data/coastal_sea_zones.geojson").then((r) => {
      if (!r.ok) throw new Error(`Sea zones HTTP ${r.status}`)
      return r.json()
    }),
  ])

  const seaIndices: number[] = []
  const seaLats: number[] = []
  const seaLons: number[] = []
  const allLats: number[] = []
  const allLons: number[] = []

  pts.forEach((p: any, idx: number) => {
    allLats.push(p.lat)
    allLons.push(p.lon)
    if (!p.is_lake) {
      seaIndices.push(idx)
      seaLats.push(p.lat)
      seaLons.push(p.lon)
    }
  })

  const marineUrl =
    `https://marine-api.open-meteo.com/v1/marine?latitude=${seaLats.join(",")}` +
    `&longitude=${seaLons.join(",")}&hourly=wave_height,wave_period,sea_surface_temperature` +
    `&cell_selection=sea&forecast_days=2`
  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${allLats.join(",")}` +
    `&longitude=${allLons.join(",")}&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m,temperature_2m` +
    `&forecast_days=2`

  const [marineRaw, windRaw] = await Promise.all([
    fetch(marineUrl).then((r) => {
      if (!r.ok) throw new Error(`Open-Meteo Marine HTTP ${r.status}`)
      return r.json()
    }),
    fetch(forecastUrl).then((r) => {
      if (!r.ok) throw new Error(`Open-Meteo Forecast HTTP ${r.status}`)
      return r.json()
    }),
  ])

  const marineList: any[] = Array.isArray(marineRaw) ? marineRaw : [marineRaw]
  const windList: any[] = Array.isArray(windRaw) ? windRaw : [windRaw]
  const marineByIdx = new Map<number, any>()
  seaIndices.forEach((ptIdx, mIdx) => {
    marineByIdx.set(ptIdx, marineList[mIdx])
  })

  const conditions: ConditionPoint[] = pts.map((p: any, idx: number) => {
    const wHourly = windList[idx]?.hourly || {}
    const mHourly = marineByIdx.get(idx)?.hourly || {}
    const times: string[] = wHourly.time || []
    const maxHours = Math.min(48, times.length)
    const classifiedHours: HourClassification[] = []

    for (let h = 0; h < maxHours; h++) {
      const wh = p.is_lake ? 0 : Number(mHourly.wave_height?.[h] ?? 0)
      const wp = p.is_lake ? null : (mHourly.wave_period?.[h] ?? null)
      const sst = p.is_lake
        ? (wHourly.temperature_2m?.[h] ?? null)
        : (mHourly.sea_surface_temperature?.[h] ?? null)
      const ws = Number(wHourly.wind_speed_10m?.[h] ?? 0)
      const wd = wHourly.wind_direction_10m?.[h] ?? null
      const wg = wHourly.wind_gusts_10m?.[h] ?? null

      const cls = classifySemaforoClient(wh, wp, ws, wd, p.coast_normal_deg ?? null, wg, sst)
      cls.hora = times[h] || `hour_${h}`
      classifiedHours.push(cls)
    }

    return {
      id: p.id,
      name: p.name,
      region: p.region,
      country: p.country,
      latitude: p.lat,
      longitude: p.lon,
      coast_normal_deg: p.coast_normal_deg ?? null,
      classified_hours: classifiedHours,
    }
  })

  return { conditions, seaJson }
}

function matchesRegion(pt: ConditionPoint, region: RegionKey): boolean {
  if (region === "all") return true
  if (region === "es") return pt.country === "ES"
  if (region === "baleares") return pt.region === "Baleares"
  if (region === "canarias") return pt.region === "Canarias"
  if (region === "it") return pt.country === "IT"
  return true
}

function formatHourLabel(iso: string | undefined, idx: number): string {
  if (!iso || !iso.includes("T")) return `T+${idx}h`
  const [datePart, timePart] = iso.split("T")
  const hhmm = timePart ? timePart.slice(0, 5) : ""
  const mmdd = datePart ? datePart.slice(5) : ""
  return `T+${idx}h · ${mmdd} ${hhmm}`
}

function formatVal(val: number | null | undefined, suffix: string, fallback = "—"): string {
  if (val === null || val === undefined || Number.isNaN(val)) return fallback
  return `${val}${suffix}`
}

export default function MapPage() {
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<any>(null)
  const popupRef = useRef<any>(null)

  const [data, setData] = useState<ConditionPoint[]>([])
  const [seaZonesGeo, setSeaZonesGeo] = useState<any | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedHour, setSelectedHour] = useState(0)
  const [activeRegion, setActiveRegion] = useState<RegionKey>("all")
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    const loader = API_BASE
      ? Promise.all([
          fetch(`${API_BASE}/api/conditions?hours=48&mode=combined`).then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`)
            return res.json()
          }),
          fetch(`${API_BASE}/api/sea-zones`).then((res) => {
            if (!res.ok) throw new Error(`Sea zones HTTP ${res.status}`)
            return res.json()
          }),
        ]).then(([condJson, seaJson]) => {
          if (!condJson.success || !Array.isArray(condJson.conditions)) {
            throw new Error("Respuesta inesperada del backend")
          }
          return { conditions: condJson.conditions as ConditionPoint[], seaJson }
        })
      : fetchServerlessData()

    loader
      .then(({ conditions, seaJson }) => {
        setData(conditions)
        if (conditions.length > 0) {
          setSelectedPointId(conditions[0].id)
        }
        if (seaJson && Array.isArray(seaJson.features)) {
          setSeaZonesGeo(seaJson)
        }
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message)
        setLoading(false)
      })
  }, [])

  const filteredPoints = useMemo(
    () => data.filter((pt) => matchesRegion(pt, activeRegion)),
    [data, activeRegion]
  )

  const counts = useMemo(() => {
    const res = { verde: 0, amarillo: 0, rojo: 0 }
    for (const pt of filteredPoints) {
      const hr = pt.classified_hours[selectedHour]
      if (hr) {
        res[hr.nivel] += 1
      }
    }
    return res
  }, [filteredPoints, selectedHour])

  const selectedPoint = useMemo(() => {
    if (filteredPoints.length === 0) return null
    return filteredPoints.find((p) => p.id === selectedPointId) ?? filteredPoints[0] ?? null
  }, [filteredPoints, selectedPointId])

  const activeRegionConfig = useMemo(
    () => REGIONS.find((r) => r.key === activeRegion) ?? REGIONS[0]!,
    [activeRegion]
  )

  const maxHourIndex = useMemo(() => {
    const len = data[0]?.classified_hours.length ?? 1
    return Math.max(0, len - 1)
  }, [data])

  const currentTimestamp = data[0]?.classified_hours[selectedHour]?.hora

  function buildSeaZoneFeatures(points: ConditionPoint[], hourIdx: number, highlightId: string | null) {
    if (!seaZonesGeo?.features) return []
    const byId = new Map(points.map((p) => [p.id, p]))
    const features: any[] = []
    for (const feat of seaZonesGeo.features) {
      const pt = byId.get(feat.properties.id)
      if (!pt) continue
      const hourData = pt.classified_hours[hourIdx]
      const nivel: SemaforoNivel = hourData?.nivel ?? "verde"
      const m = hourData?.clasificacion
      features.push({
        type: "Feature",
        geometry: feat.geometry,
        properties: {
          id: pt.id,
          name: pt.name,
          region: pt.region,
          country: pt.country,
          lat: pt.latitude,
          lon: pt.longitude,
          nivel,
          color: NIVEL_COLORS[nivel],
          is_selected: pt.id === highlightId ? 1 : 0,
          rama_a: hourData?.rama_a ?? "verde",
          rama_b: hourData?.rama_b ?? "verde",
          rama_c: hourData?.rama_c ?? "verde",
          razones: (hourData?.razones ?? []).join(", "),
          wave_height: m?.wave_height_m ?? null,
          wave_period: m?.wave_period_s ?? null,
          wind_speed: m?.wind_speed_kmh ?? null,
          v_off: m?.v_off_kmh ?? null,
          peralte: m?.peralte_S ?? null,
          sst: m?.sea_surface_temperature_c ?? null,
        },
      })
    }
    return features
  }

  function buildPlainReasons(props: any): string[] {
    const reasons: string[] = []
    const vOff = Number(props.v_off ?? 0)
    const wind = Number(props.wind_speed ?? 0)
    const wave = Number(props.wave_height ?? 0)
    const steep = props.peralte != null ? Number(props.peralte) : 0

    if (vOff > 15) reasons.push("💨 Viento fuerte de tierra (terral): te empujaría mar adentro y costaría mucho volver.")
    else if (vOff > 5) reasons.push("💨 Brisa de tierra (terral moderado): tiende a alejarte de la orilla; no te separes mucho.")

    if (wind > 28) reasons.push("🌬️ Viento muy fuerte: difícil avanzar y mantener el rumbo.")
    else if (wind > 18) reasons.push("🌬️ Viento moderado: notarás resistencia al remar.")

    if (wave > 1.2) reasons.push("🌊 Olas grandes (>1.2 m): difícil mantener el equilibrio.")
    else if (wave > 0.6) reasons.push("🌊 Oleaje moderado (>0.6 m): la tabla se moverá bastante.")

    if (steep > 0.08) reasons.push("⚡ Mar muy picado (chop): olas cortas y seguidas que desestabilizan mucho.")
    else if (steep > 0.04) reasons.push("⚡ Agua movida (chop): olitas cortas algo incómodas.")

    if (reasons.length === 0) {
      reasons.push("✅ Mar en calma y viento suave: condiciones ideales para remar con seguridad.")
    }
    return reasons
  }

  function openRichPopup(map: any, lngLat: [number, number], props: any) {
    if (popupRef.current) {
      popupRef.current.remove()
    }
    const nivel = String(props.nivel || "verde").toUpperCase()
    const badgeColor = NIVEL_COLORS[(props.nivel as SemaforoNivel) || "verde"]
    const plainReasons = buildPlainReasons(props)
      .map((r) => `<div style="margin-bottom:4px;">${r}</div>`)
      .join("")
    const html = `
      <div style="font-family:system-ui,sans-serif;min-width:230px;max-width:280px;color:#0f172a;font-size:12px;line-height:1.45;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
          <div>
            <strong style="font-size:13px;">${props.name}</strong>
            <div style="color:#64748b;font-size:11px;">${props.region} (${props.country})</div>
          </div>
          <span style="background:${badgeColor};color:#fff;padding:2px 8px;border-radius:999px;font-weight:700;font-size:11px;">${nivel}</span>
        </div>
        <div style="border-top:1px solid #e2e8f0;padding-top:6px;margin-bottom:6px;color:#1e293b;">
          ${plainReasons}
        </div>
        <div style="display:flex;justify-content:space-between;border-top:1px solid #e2e8f0;padding-top:5px;font-size:11px;color:#475569;">
          <span>💨 ${props.wind_speed ?? "—"} km/h${props.wind_speed != null ? ` (${Math.round(Number(props.wind_speed) / 1.852)} kt)` : ""}</span>
          <span>🌊 ${props.wave_height ?? "—"} m</span>
          <span>🌡️ ${props.sst ?? "—"} °C</span>
        </div>
      </div>
    `
    popupRef.current = new window.maplibregl.Popup({ closeButton: true, closeOnClick: true })
      .setLngLat(lngLat)
      .setHTML(html)
      .addTo(map)
  }

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current || data.length === 0 || !seaZonesGeo) return
    if (typeof window === "undefined" || !window.maplibregl) return

    const map = new window.maplibregl.Map({
      container: mapContainerRef.current,
      style: MAP_STYLE,
      center: activeRegionConfig.center,
      zoom: activeRegionConfig.zoom,
      maxZoom: 18,
      attributionControl: false,
    })

    map.addControl(new window.maplibregl.NavigationControl(), "bottom-right")

    map.on("load", () => {
      const features = buildSeaZoneFeatures(filteredPoints, selectedHour, selectedPointId)
      map.addSource("sea-zones-source", {
        type: "geojson",
        data: { type: "FeatureCollection", features },
      })
      map.addLayer({
        id: "sea-zones-fill",
        type: "fill",
        source: "sea-zones-source",
        paint: {
          "fill-color": ["get", "color"],
          "fill-opacity": [
            "case",
            ["==", ["get", "is_selected"], 1],
            0.68,
            0.46,
          ],
        },
      })
      map.addLayer({
        id: "sea-zones-outline",
        type: "line",
        source: "sea-zones-source",
        paint: {
          "line-color": [
            "case",
            ["==", ["get", "is_selected"], 1],
            "#0f172a",
            "#ffffff",
          ],
          "line-width": [
            "case",
            ["==", ["get", "is_selected"], 1],
            2.4,
            0.8,
          ],
          "line-opacity": 0.75,
        },
      })

      map.on("click", "sea-zones-fill", (e: any) => {
        const feat = e.features?.[0]
        if (!feat) return
        const props = feat.properties
        setSelectedPointId(props.id)
        openRichPopup(map, [e.lngLat.lng, e.lngLat.lat], props)
      })

      map.on("mouseenter", "sea-zones-fill", () => {
        map.getCanvas().style.cursor = "pointer"
      })
      map.on("mouseleave", "sea-zones-fill", () => {
        map.getCanvas().style.cursor = ""
      })

      mapRef.current = map
    })
  }, [data, seaZonesGeo])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !map.loaded() || !seaZonesGeo) return
    const source = map.getSource("sea-zones-source")
    if (source) {
      const features = buildSeaZoneFeatures(filteredPoints, selectedHour, selectedPointId)
      source.setData({ type: "FeatureCollection", features })
    }
  }, [filteredPoints, selectedHour, selectedPointId, seaZonesGeo])

  function handleRegionSelect(region: RegionConfig) {
    setActiveRegion(region.key)
    const firstInRegion = data.find((pt) => matchesRegion(pt, region.key))
    if (firstInRegion) {
      setSelectedPointId(firstInRegion.id)
    }
    if (mapRef.current) {
      mapRef.current.flyTo({
        center: region.center,
        zoom: region.zoom,
        duration: 900,
      })
    }
  }

  const selectedHourData = selectedPoint?.classified_hours[selectedHour]

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950 text-slate-100">
      <div ref={mapContainerRef} id="map-container" className="w-full h-full" />

      {/* Top HUD: Brand, Region Selector Pills, Live Counters, Emergency Badge */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl bg-slate-900/90 px-3 py-2.5 shadow-lg backdrop-blur border border-slate-700/70">
          <div className="mr-2 flex items-center gap-2">
            <span className="text-base font-bold tracking-tight text-white">🏄‍♂️ PaddleRadar</span>
            <span className="rounded-md bg-sky-500/20 px-2 py-0.5 text-[11px] font-medium text-sky-300 border border-sky-500/30">
              {filteredPoints.length} zonas
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {REGIONS.map((region) => {
              const isActive = activeRegion === region.key
              return (
                <button
                  key={region.key}
                  type="button"
                  onClick={() => handleRegionSelect(region)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    isActive
                      ? "bg-sky-500 text-white shadow"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {region.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl bg-slate-900/90 px-3 py-2 shadow-lg backdrop-blur border border-slate-700/70 text-xs">
          {error ? (
            <span className="font-semibold text-red-400">Error API: {error}</span>
          ) : loading ? (
            <span className="text-slate-300">Cargando previsión marina...</span>
          ) : (
            <>
              <span className="inline-flex items-center gap-1 rounded-md bg-green-500/15 px-2 py-1 font-semibold text-green-300">
                🟢 {counts.verde} Verde
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-1 font-semibold text-amber-300">
                🟡 {counts.amarillo} Amarillo
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-red-500/15 px-2 py-1 font-semibold text-red-300">
                🔴 {counts.rojo} Rojo
              </span>
              <span className="ml-1 rounded-md bg-rose-500/20 px-2 py-1 font-semibold text-rose-200 border border-rose-500/40">
                🆘 {activeRegionConfig.emergency}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Left Zone Inspector Panel */}
      {selectedPoint && selectedHourData && (
        <div className="absolute left-3 top-28 md:top-20 z-10 w-72 max-w-[calc(100vw-24px)] rounded-xl bg-slate-900/90 p-3.5 shadow-xl backdrop-blur border border-slate-700/70 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-sm font-bold text-white">{selectedPoint.name}</div>
              <div className="text-[11px] text-slate-400">
                {selectedPoint.region} · {selectedPoint.country}
                {selectedPoint.coast_normal_deg !== null ? ` · normal ${selectedPoint.coast_normal_deg}°` : ""}
              </div>
            </div>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${NIVEL_BADGE_CLASS[selectedHourData.nivel]}`}
            >
              {selectedHourData.nivel}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-800 pt-2.5">
            <div className="rounded-lg bg-slate-800/70 p-2">
              <div className="text-[11px] text-slate-400">Oleaje (H)</div>
              <div className="text-sm font-semibold text-white">
                {formatVal(selectedHourData.clasificacion.wave_height_m, " m")}
              </div>
            </div>
            <div className="rounded-lg bg-slate-800/70 p-2">
              <div className="text-[11px] text-slate-400">Período (T)</div>
              <div className="text-sm font-semibold text-white">
                {formatVal(selectedHourData.clasificacion.wave_period_s, " s")}
              </div>
            </div>
            <div className="rounded-lg bg-slate-800/70 p-2">
              <div className="text-[11px] text-slate-400">Viento (|v|)</div>
              <div className="text-sm font-semibold text-white">
                {formatVal(selectedHourData.clasificacion.wind_speed_kmh, " km/h")}
                {selectedHourData.clasificacion.wind_speed_kmh != null
                  ? ` (${Math.round(selectedHourData.clasificacion.wind_speed_kmh / 1.852)} kt)`
                  : ""}
              </div>
            </div>
            <div className="rounded-lg bg-slate-800/70 p-2">
              <div className="text-[11px] text-slate-400">Deriva offshore (v_off)</div>
              <div className="text-sm font-semibold text-white">
                {formatVal(selectedHourData.clasificacion.v_off_kmh, " km/h")}
              </div>
            </div>
            <div className="rounded-lg bg-slate-800/70 p-2">
              <div className="text-[11px] text-slate-400">Peralte (S)</div>
              <div className="text-sm font-semibold text-white">
                {formatVal(selectedHourData.clasificacion.peralte_S, "")}
              </div>
            </div>
            <div className="rounded-lg bg-slate-800/70 p-2">
              <div className="text-[11px] text-slate-400">Temp. Mar</div>
              <div className="text-sm font-semibold text-white">
                {formatVal(selectedHourData.clasificacion.sea_surface_temperature_c, " °C")}
              </div>
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-1 border-t border-slate-800 pt-2 text-[11px]">
            <span className={`rounded px-1.5 py-0.5 ${NIVEL_BADGE_CLASS[selectedHourData.rama_a]}`}>
              A: {selectedHourData.rama_a}
            </span>
            <span className={`rounded px-1.5 py-0.5 ${NIVEL_BADGE_CLASS[selectedHourData.rama_b]}`}>
              B: {selectedHourData.rama_b}
            </span>
            <span className={`rounded px-1.5 py-0.5 ${NIVEL_BADGE_CLASS[selectedHourData.rama_c]}`}>
              C: {selectedHourData.rama_c}
            </span>
          </div>
        </div>
      )}

      {/* Bottom 48h Windy-style Time Scrubber */}
      <div className="absolute bottom-4 left-1/2 z-10 flex w-[94vw] max-w-2xl -translate-x-1/2 flex-col gap-1.5 rounded-xl bg-slate-900/92 px-4 py-3 shadow-xl backdrop-blur border border-slate-700/70">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-200">
            {selectedHour < 24 ? "Hoy" : "Mañana"} · Previsión 48h
          </span>
          <span className="rounded-md bg-sky-500/20 px-2 py-0.5 font-mono font-bold text-sky-300 border border-sky-500/30">
            {formatHourLabel(currentTimestamp, selectedHour)}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={maxHourIndex}
          value={selectedHour}
          onChange={(e) => setSelectedHour(parseInt(e.target.value, 10))}
          className="w-full accent-sky-400 cursor-pointer"
        />
        <div className="grid gap-0.5 text-[10px] font-mono text-slate-400" style={{ gridTemplateColumns: "repeat(16, minmax(0, 1fr))" }}>
          {Array.from({ length: Math.min(16, Math.ceil((maxHourIndex + 1) / 3)) }, (_, k) => k * 3).map((hIdx) => {
            const isActive = Math.abs(selectedHour - hIdx) <= 1
            const hourLabel = String(hIdx % 24).padStart(2, "0")
            return (
              <button
                key={hIdx}
                type="button"
                onClick={() => setSelectedHour(Math.min(hIdx, maxHourIndex))}
                className={`rounded py-0.5 text-center transition ${
                  hIdx === 24 ? "border-l border-slate-600/80" : ""
                } ${isActive ? "bg-sky-500/20 font-bold text-sky-300" : "hover:text-slate-200"}`}
              >
                {hourLabel}
              </button>
            )
          })}
        </div>
        <div className="grid grid-cols-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          <span className={selectedHour < 24 ? "text-sky-300" : ""}>Hoy</span>
          <span className={`border-l border-slate-700 pl-1.5 ${selectedHour >= 24 ? "text-sky-300" : ""}`}>
            Mañana
          </span>
        </div>
      </div>
    </div>
  )
}
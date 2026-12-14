"use client"

import { useEffect, useMemo, useRef, useState } from "react"

declare global {
  interface Window {
    maplibregl: any
  }
}

type SemaforoNivel = "verde" | "amarillo" | "rojo"
type Lang = "es" | "it"
type RegionKey =
  | "es_all"
  | "cantabrico"
  | "mediterraneo"
  | "andalucia"
  | "canarias"
  | "italia"
  | "laghi"
type GlossaryTopic = "terral" | "chop" | "olas"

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
  center: [number, number]
  zoom: number
  country: "ES" | "IT"
  emergency: string
}

const REGIONS: RegionConfig[] = [
  { key: "es_all", center: [-3.5, 39.8], zoom: 5.2, country: "ES", emergency: "112" },
  { key: "cantabrico", center: [-5.5, 43.2], zoom: 6.7, country: "ES", emergency: "112" },
  { key: "mediterraneo", center: [1.6, 39.8], zoom: 6.4, country: "ES", emergency: "112" },
  { key: "andalucia", center: [-4.6, 36.6], zoom: 7.0, country: "ES", emergency: "112" },
  { key: "canarias", center: [-15.7, 28.4], zoom: 7.3, country: "ES", emergency: "112" },
  { key: "italia", center: [12.5, 41.6], zoom: 5.3, country: "IT", emergency: "118" },
  { key: "laghi", center: [10.3, 45.1], zoom: 6.8, country: "IT", emergency: "118" },
]

const GLOSSARY: Record<Lang, Record<GlossaryTopic, { label: string; text: string }>> = {
  es: {
    terral: {
      label: "Viento de tierra (Terral)",
      text: "Sopla desde la playa hacia el mar abierto. En paddle surf es el mayor peligro porque te aleja rápido de la orilla y remar de vuelta cuesta el doble.",
    },
    chop: {
      label: "Mar picado (Chop)",
      text: "Olas muy seguidas y cortas levantadas por el viento local. Aunque no sean altas, hacen que la tabla rebote y sea más difícil mantener el equilibrio.",
    },
    olas: {
      label: "Altura de ola",
      text: "Por encima de 0.6 m ya exige equilibrio y experiencia. Por encima de 1.2 m es peligroso para SUP de paseo, especialmente en la rompiente.",
    },
  },
  it: {
    terral: {
      label: "Vento da terra",
      text: "Soffia dalla spiaggia verso il mare aperto. Nel SUP è il pericolo principale perché ti spinge al largo rendendo molto faticoso il rientro.",
    },
    chop: {
      label: "Mare mosso (Chop)",
      text: "Onde corte e frequenti create dal vento locale. Anche se non sono alte, rendono la tavola instabile.",
    },
    olas: {
      label: "Altezza delle onde",
      text: "Sopra 0.6 m richiede equilibrio ed esperienza. Sopra 1.2 m è sconsigliato per il SUP amatoriale.",
    },
  },
}

const I18N = {
  es: {
    regions: {
      es_all: "España",
      cantabrico: "Cantábrico",
      mediterraneo: "Mediterráneo",
      andalucia: "Andalucía",
      canarias: "Canarias",
      italia: "Italia",
      laghi: "Grandes Lagos",
    } as Record<RegionKey, string>,
    ctaTitle: "¿Es seguro salir hoy con tu tabla de paddle surf?",
    ctaDesc:
      "Explora el semáforo en tiempo real de toda la costa y los grandes lagos para evitar viento terral, olas peligrosas o mar picado antes de entrar al agua.",
    v: "Verde",
    a: "Amarillo",
    r: "Rojo",
    st: {
      verde: "VERDE — Buen día para remar",
      amarillo: "AMARILLO — Ve con precaución",
      rojo: "ROJO — Mejor no salir",
    } as Record<SemaforoNivel, string>,
    why: "¿Por qué este semáforo?",
    hint: "Arrastra para explorar toda la costa · Rueda para hacer zoom · Clica una zona",
    flags: {
      terral: "ⓘ ¿Qué es el terral?",
      chop: "ⓘ ¿Qué es el mar picado?",
      olas: "ⓘ ¿Cómo afectan las olas?",
    },
    wind: "Viento",
    wave: "Olas",
    temp: "Agua / Aire",
    emerg: "Emergencias",
    today: "Hoy",
    tomorrow: "Mañana",
    lakeBadge: "Lago",
    lakeNoSwell: "Lago (sin ola oceánica)",
    loading: "Cargando previsión marina...",
    zonesCount: "zonas",
    ok: "✅ Agua tranquila y viento suave: condiciones ideales para disfrutar del paddle surf con seguridad.",
    okLake: "✅ Lago tranquilo y viento suave: condiciones ideales para remar en el lago.",
    voffR: "💨 Viento fuerte de tierra (terral): te empujaría mar adentro y costaría mucho volver a la orilla.",
    voffA: "💨 Brisa de tierra (terral moderado): tiende a alejarte de la costa; quédate cerca de la orilla.",
    windR: "🌬️ Viento muy fuerte: te costará avanzar, girar y mantener el rumbo sobre la tabla.",
    windA: "🌬️ Viento moderado: notarás resistencia al remar, especialmente si vas contra el viento.",
    waveR: "🌊 Olas grandes (> 1.2 m): difícil mantener el equilibrio y riesgo de caída en la rompiente.",
    waveA: "🌊 Oleaje moderado (> 0.6 m): la tabla se moverá bastante; recomendado solo si ya tienes soltura.",
    chopR: "⚡ Mar muy picado (chop): olas cortas y muy seguidas que desestabilizan mucho la tabla.",
    chopA: "⚡ Agua movida (chop): olitas cortas que hacen el remo algo incómodo.",
  },
  it: {
    regions: {
      es_all: "Spagna",
      cantabrico: "Cantabrico",
      mediterraneo: "Mediterraneo",
      andalucia: "Andalusia",
      canarias: "Canarie",
      italia: "Italia",
      laghi: "Grandi Laghi",
    } as Record<RegionKey, string>,
    ctaTitle: "È sicuro uscire oggi con la tua tavola da SUP?",
    ctaDesc:
      "Controlla il semaforo in tempo reale su tutta la costa e i grandi laghi per evitare vento da terra, onde forti o mare mosso prima di entrare in acqua.",
    v: "Verde",
    a: "Giallo",
    r: "Rosso",
    st: {
      verde: "VERDE — Ottimo per pagaiare",
      amarillo: "GIALLO — Uscire con cautela",
      rojo: "ROSSO — Meglio non uscire",
    } as Record<SemaforoNivel, string>,
    why: "Perché questo semaforo?",
    hint: "Trascina per esplorare tutta la costa · Rotellina per zoom · Clicca una zona",
    flags: {
      terral: "ⓘ Cos'è il vento da terra?",
      chop: "ⓘ Cos'è il mare mosso?",
      olas: "ⓘ Come influiscono le onde?",
    },
    wind: "Vento",
    wave: "Onde",
    temp: "Acqua / Aria",
    emerg: "Emergenze",
    today: "Oggi",
    tomorrow: "Domani",
    lakeBadge: "Lago",
    lakeNoSwell: "Lago (senza moto oceanico)",
    loading: "Caricamento previsioni marine...",
    zonesCount: "zone",
    ok: "✅ Acqua calma e vento leggero: condizioni ideali per il paddle surf in sicurezza.",
    okLake: "✅ Lago calmo e vento leggero: condizioni ideali per pagaiare sul lago.",
    voffR: "💨 Vento forte da terra: ti spingerebbe al largo rendendo molto difficile il rientro.",
    voffA: "💨 Brezza da terra moderata: tende ad allontanarti dalla riva; resta vicino alla costa.",
    windR: "🌬️ Vento molto forte: faticoso avanzare e mantenere la direzione sulla tavola.",
    windA: "🌬️ Vento moderato: sentirai resistenza pagaiando controvento.",
    waveR: "🌊 Onde grandi (> 1.2 m): difficile restare in equilibrio, rischio caduta vicino a riva.",
    waveA: "🌊 Onde moderate (> 0.6 m): tavola instabile; consigliato solo a chi ha già esperienza.",
    chopR: "⚡ Mare molto formato (chop): onde corte e ripide che sbilanciano molto la tavola.",
    chopA: "⚡ Acqua mossa (chop): piccole onde corte che rendono la pagaiata meno fluida.",
  },
}

const MAP_STYLE = {
  version: 8,
  sources: {
    esriDarkBase: {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      attribution: "© Esri, HERE, Garmin, © OpenStreetMap contributors",
    },
    esriDarkLabels: {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
    },
  },
  layers: [
    { id: "esri-dark-base", type: "raster", source: "esriDarkBase" },
    { id: "esri-dark-labels", type: "raster", source: "esriDarkLabels" },
  ],
}

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "").trim()

const NIVEL_COLORS: Record<SemaforoNivel, string> = {
  verde: "#22c55e",
  amarillo: "#f59e0b",
  rojo: "#ef4444",
}

function classifySemaforoClient(
  waveHeight: number,
  wavePeriod: number | null,
  windSpeed: number,
  windDirection: number | null,
  coastNormalDeg: number | null,
  windGusts: number | null,
  sst: number | null
): ClassifiedHour {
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
    const isLake = Boolean(p.is_lake || String(p.id).startsWith("lago-"))
    if (!isLake) {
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
    const isLake = Boolean(p.is_lake || String(p.id).startsWith("lago-"))
    const wHourly = windList[idx]?.hourly || {}
    const mHourly = marineByIdx.get(idx)?.hourly || {}
    const times: string[] = wHourly.time || []
    const maxHours = Math.min(48, times.length)
    const classifiedHours: ClassifiedHour[] = []

    for (let h = 0; h < maxHours; h++) {
      const wh = isLake ? 0 : Number(mHourly.wave_height?.[h] ?? 0)
      const wp = isLake ? null : (mHourly.wave_period?.[h] ?? null)
      const sst = isLake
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
      timezone: "Europe/Madrid",
      coast_normal_deg: p.coast_normal_deg ?? null,
      classified_hours: classifiedHours,
    }
  })

  return { conditions, seaJson }
}

function matchesRegion(pt: ConditionPoint, region: RegionKey): boolean {
  if (region === "es_all") return pt.country === "ES"
  if (region === "cantabrico") {
    return (
      pt.country === "ES" &&
      (pt.region === "Asturias" || pt.region === "Cantabria" || pt.region === "País Vasco")
    )
  }
  if (region === "mediterraneo") {
    return (
      pt.country === "ES" &&
      (pt.region === "Cataluña" ||
        pt.region === "Comunidad Valenciana" ||
        pt.region === "Murcia" ||
        pt.region === "Baleares")
    )
  }
  if (region === "andalucia") return pt.country === "ES" && pt.region === "Andalucía"
  if (region === "canarias") return pt.country === "ES" && pt.region === "Canarias"
  if (region === "italia") return pt.country === "IT"
  if (region === "laghi") return pt.country === "IT" && pt.id.startsWith("lago-")
  return true
}

function buildPlainReasons(
  isLake: boolean,
  vOff: number,
  wind: number,
  wave: number,
  steep: number | null,
  t: (typeof I18N)["es"]
): { lvl: SemaforoNivel; text: string }[] {
  const items: { lvl: SemaforoNivel; text: string }[] = []

  if (vOff > 15) items.push({ lvl: "rojo", text: t.voffR })
  else if (vOff > 5) items.push({ lvl: "amarillo", text: t.voffA })

  if (wind > 28) items.push({ lvl: "rojo", text: t.windR })
  else if (wind > 18) items.push({ lvl: "amarillo", text: t.windA })

  if (wave > 1.2) items.push({ lvl: "rojo", text: t.waveR })
  else if (wave > 0.6) items.push({ lvl: "amarillo", text: t.waveA })

  if (steep !== null && steep > 0.08) items.push({ lvl: "rojo", text: t.chopR })
  else if (steep !== null && steep > 0.04) items.push({ lvl: "amarillo", text: t.chopA })

  if (items.length === 0) {
    items.push({ lvl: "verde", text: isLake ? t.okLake : t.ok })
  }
  return items
}

function formatHourTag(iso: string | undefined, idx: number, t: (typeof I18N)["es"]): string {
  const dayLbl = idx < 24 ? t.today : t.tomorrow
  if (!iso || !iso.includes("T")) return `${dayLbl} · T+${idx}h`
  const hhmm = iso.split("T")[1]?.slice(0, 5) ?? ""
  return `${dayLbl} · ${hhmm}`
}

function formatShortDate(iso: string | undefined): string {
  if (!iso || !iso.includes("T")) return ""
  const parts = iso.split("T")[0]?.split("-")
  if (!parts || parts.length < 3) return ""
  return `${parts[2]}/${parts[1]}`
}

export default function MapPage() {
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<any>(null)
  const popupRef = useRef<any>(null)
  const programmaticMoveRef = useRef(false)
  const langRef = useRef<Lang>("es")

  const [data, setData] = useState<ConditionPoint[]>([])
  const [seaZonesGeo, setSeaZonesGeo] = useState<any | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedHour, setSelectedHour] = useState(0)
  const [activeRegion, setActiveRegion] = useState<RegionKey>("es_all")
  const [selectedPointId, setSelectedPointId] = useState<string>("barcelona")
  const [lang, setLang] = useState<Lang>("es")
  const [openTopic, setOpenTopic] = useState<GlossaryTopic | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [hudExpandedMobile, setHudExpandedMobile] = useState(false)

  const t = I18N[lang]

  useEffect(() => {
    langRef.current = lang
  }, [lang])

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
        const initial = conditions.find((c) => c.id === "barcelona") ?? conditions[0]
        if (initial) setSelectedPointId(initial.id)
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
      if (hr) res[hr.nivel] += 1
    }
    return res
  }, [filteredPoints, selectedHour])

  const selectedPoint = useMemo(() => {
    if (data.length === 0) return null
    return (
      data.find((p) => p.id === selectedPointId) ??
      filteredPoints[0] ??
      data[0] ??
      null
    )
  }, [data, filteredPoints, selectedPointId])

  const activeRegionConfig = useMemo(
    () => REGIONS.find((r) => r.key === activeRegion) ?? REGIONS[0]!,
    [activeRegion]
  )

  const maxHourIndex = useMemo(() => {
    const len = data[0]?.classified_hours.length ?? 1
    return Math.max(0, len - 1)
  }, [data])

  const currentTimestamp = data[0]?.classified_hours[selectedHour]?.hora
  const day0Label = formatShortDate(data[0]?.classified_hours[0]?.hora)
  const day1Label = formatShortDate(data[0]?.classified_hours[24]?.hora)

  useEffect(() => {
    if (!isPlaying || maxHourIndex <= 0) return
    const timer = window.setInterval(() => {
      setSelectedHour((prev) => (prev + 1) % (maxHourIndex + 1))
    }, 750)
    return () => window.clearInterval(timer)
  }, [isPlaying, maxHourIndex])

  function buildSeaZoneFeatures(
    points: ConditionPoint[],
    hourIdx: number,
    highlightId: string | null
  ) {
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
          is_lake: pt.id.startsWith("lago-") ? 1 : 0,
          lat: pt.latitude,
          lon: pt.longitude,
          nivel,
          color: NIVEL_COLORS[nivel],
          is_selected: pt.id === highlightId ? 1 : 0,
          wave_height: m?.wave_height_m ?? 0,
          wind_speed: m?.wind_speed_kmh ?? 0,
          v_off: m?.v_off_kmh ?? 0,
          peralte: m?.peralte_S ?? null,
          sst: m?.sea_surface_temperature_c ?? null,
        },
      })
    }
    return features
  }

  function openRichPopup(map: any, lngLat: [number, number], props: any) {
    if (popupRef.current) popupRef.current.remove()
    const currentT = I18N[langRef.current]
    const nivel = (props.nivel as SemaforoNivel) || "verde"
    const badgeColor = NIVEL_COLORS[nivel]
    const isLake = Boolean(props.is_lake || String(props.id).startsWith("lago-"))
    const reasons = buildPlainReasons(
      isLake,
      Number(props.v_off ?? 0),
      Number(props.wind_speed ?? 0),
      Number(props.wave_height ?? 0),
      props.peralte != null ? Number(props.peralte) : null,
      currentT
    )
      .map((r) => `<div style="margin-bottom:4px;">${r.text}</div>`)
      .join("")

    const windKmh = Number(props.wind_speed ?? 0)
    const windKt = Math.round(windKmh / 1.852)

    const html = `
      <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;min-width:230px;max-width:280px;color:#f1f5f9;font-size:12px;line-height:1.45;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:7px;">
          <div>
            <strong style="font-size:13px;color:#fff;">${props.name}</strong>
            <div style="color:#94a3b8;font-size:11px;">${props.region} (${props.country})</div>
          </div>
          <span style="background:${badgeColor};color:#07111e;padding:2px 8px;border-radius:999px;font-weight:800;font-size:10.5px;text-transform:uppercase;">${nivel}</span>
        </div>
        <div style="border-top:1px solid rgba(148,163,184,0.2);padding-top:7px;margin-bottom:7px;color:#e2e8f0;">
          ${reasons}
        </div>
        <div style="display:flex;justify-content:space-between;border-top:1px solid rgba(148,163,184,0.2);padding-top:6px;font-size:11px;color:#94a3b8;">
          <span>💨 ${windKmh} km/h · ${windKt} kt</span>
          <span>🌊 ${isLake ? currentT.lakeBadge : `${props.wave_height ?? "—"} m`}</span>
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
      const features = buildSeaZoneFeatures(data, selectedHour, selectedPointId)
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
            0.82,
            0.58,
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
            "#ffffff",
            ["get", "color"],
          ],
          "line-width": [
            "case",
            ["==", ["get", "is_selected"], 1],
            2.4,
            0.9,
          ],
          "line-opacity": 0.9,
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

      map.on("moveend", () => {
        if (programmaticMoveRef.current) {
          programmaticMoveRef.current = false
          return
        }
        const c = map.getCenter()
        const lon = c.lng
        const lat = c.lat
        let detected: RegionKey = "es_all"
        if (lat < 32.0 && lon < -10.0) {
          detected = "canarias"
        } else if (lon >= 6.5) {
          if (lat >= 44.5 && lon >= 7.8 && lon <= 12.8) detected = "laghi"
          else detected = "italia"
        } else if (lat >= 41.8 && lon <= -1.2) {
          detected = "cantabrico"
        } else if (lat <= 37.8 && lon <= -1.2) {
          detected = "andalucia"
        } else if (lon >= -1.2 && lon <= 5.5) {
          detected = "mediterraneo"
        } else {
          detected = "es_all"
        }

        setActiveRegion((prev) => (prev !== detected ? detected : prev))
        const targetLang: Lang = detected === "italia" || detected === "laghi" ? "it" : "es"
        setLang((prev) => (prev !== targetLang ? targetLang : prev))
      })

      mapRef.current = map
    })
  }, [data, seaZonesGeo])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !map.loaded() || !seaZonesGeo) return
    const source = map.getSource("sea-zones-source")
    if (source) {
      const features = buildSeaZoneFeatures(data, selectedHour, selectedPointId)
      source.setData({ type: "FeatureCollection", features })
    }
  }, [data, selectedHour, selectedPointId, seaZonesGeo])

  function handleRegionSelect(region: RegionConfig) {
    setActiveRegion(region.key)
    const nextLang: Lang = region.country === "IT" ? "it" : "es"
    setLang(nextLang)

    const targetPt =
      region.key === "laghi"
        ? data.find((pt) => pt.id === "lago-como")
        : data.find((pt) => matchesRegion(pt, region.key))
    if (targetPt) setSelectedPointId(targetPt.id)

    if (mapRef.current) {
      programmaticMoveRef.current = true
      mapRef.current.flyTo({
        center: region.center,
        zoom: region.zoom,
        duration: 900,
      })
    }
  }

  const selectedHourData = selectedPoint?.classified_hours[selectedHour]
  const isSelectedLake = Boolean(selectedPoint?.id.startsWith("lago-"))

  const plainReasons = useMemo(() => {
    if (!selectedHourData) return []
    const m = selectedHourData.clasificacion
    return buildPlainReasons(
      isSelectedLake,
      Number(m.v_off_kmh ?? 0),
      Number(m.wind_speed_kmh ?? 0),
      Number(m.wave_height_m ?? 0),
      m.peralte_S ?? null,
      t
    )
  }, [selectedHourData, isSelectedLake, t])

  const progressPct = maxHourIndex > 0 ? (selectedHour / maxHourIndex) * 100 : 0
  const hourTicks = useMemo(
    () => Array.from({ length: Math.min(16, Math.ceil((maxHourIndex + 1) / 3)) }, (_, k) => k * 3),
    [maxHourIndex]
  )

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#07111e] text-[#f1f5f9] select-none">
      {/* Background Interactive MapLibre Canvas (explicitly z-0) */}
      <div ref={mapContainerRef} id="map-container" className="fixed inset-0 z-0 h-full w-full" />

      {/* Floating Top Stack: Header + CTA + Legend + Mobile HUD Toggle (z-20, zero overlap) */}
      <div className="pointer-events-none fixed top-2.5 left-2.5 right-2.5 md:top-3 md:left-3 md:right-3 z-20 flex flex-col gap-2">
        <header className="pointer-events-auto flex flex-col gap-2 rounded-[14px] border border-[rgba(148,163,184,0.2)] bg-[rgba(10,20,34,0.92)] px-3 py-2 md:px-4 md:py-2.5 shadow-2xl backdrop-blur-md">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div
                  className="h-[13px] w-[13px] shrink-0 rounded-full shadow-[0_0_12px_rgba(56,189,248,0.45)]"
                  style={{
                    background:
                      "conic-gradient(#22c55e 0 120deg, #f59e0b 120deg 240deg, #ef4444 240deg 360deg)",
                  }}
                />
                <h1 className="text-[16px] md:text-[17px] font-extrabold tracking-tight text-[#f1f5f9]">
                  🏄‍♂️ PaddleRadar
                </h1>
                <span className="rounded-full border border-[rgba(56,189,248,0.3)] bg-[rgba(56,189,248,0.14)] px-2 py-0.5 text-[10.5px] md:text-[11px] font-semibold text-[#bae6fd] tabular-nums">
                  {filteredPoints.length} {t.zonesCount}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setLang((prev) => (prev === "es" ? "it" : "es"))}
                className="md:hidden shrink-0 rounded-lg border border-[rgba(148,163,184,0.25)] bg-[rgba(30,41,59,0.95)] px-2.5 py-1 text-[11.5px] font-bold text-[#f1f5f9] transition hover:border-[#38bdf8]"
              >
                {lang === "es" ? "ES · 112" : "IT · 118"}
              </button>
            </div>

            <div className="flex flex-nowrap md:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 md:pb-0">
              {REGIONS.map((region) => {
                const isActive = activeRegion === region.key
                return (
                  <button
                    key={region.key}
                    type="button"
                    onClick={() => handleRegionSelect(region)}
                    className={`shrink-0 rounded-full border px-2.5 py-1 md:px-3 text-[11.5px] md:text-[12px] font-medium transition ${
                      isActive
                        ? "border-[#38bdf8] bg-[rgba(56,189,248,0.2)] text-[#e0f2fe]"
                        : "border-[rgba(148,163,184,0.2)] bg-[rgba(30,41,59,0.85)] text-[#94a3b8] hover:border-[rgba(148,163,184,0.45)] hover:text-[#f1f5f9]"
                    }`}
                  >
                    {t.regions[region.key]}
                  </button>
                )
              })}
              <button
                type="button"
                onClick={() => setLang((prev) => (prev === "es" ? "it" : "es"))}
                className="hidden md:inline-flex shrink-0 ml-1 rounded-lg border border-[rgba(148,163,184,0.25)] bg-[rgba(30,41,59,0.95)] px-2.5 py-1 text-[12px] font-bold text-[#f1f5f9] transition hover:border-[#38bdf8]"
              >
                {lang === "es" ? "ES · 112" : "IT · 118"}
              </button>
            </div>
          </div>
        </header>

        {/* Engaging CTA Banner (desktop only so mobile map stays spacious) */}
        <div className="pointer-events-auto hidden md:flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[rgba(56,189,248,0.28)] bg-[linear-gradient(90deg,rgba(56,189,248,0.16),rgba(34,197,94,0.12))] bg-[rgba(10,20,34,0.88)] px-3.5 py-2 text-[12.5px] leading-snug shadow-lg backdrop-blur-md">
          <strong className="text-[#e0f2fe]">{t.ctaTitle}</strong>
          <span className="text-[#cbd5e1]">{t.ctaDesc}</span>
        </div>

        {/* Row 2: Legend Counters (left) + Mobile Spot Pill (right) */}
        <div className="flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2 md:gap-3 rounded-[10px] border border-[rgba(148,163,184,0.2)] bg-[rgba(13,25,42,0.94)] px-2.5 py-1.5 md:px-3 md:py-2 text-[11px] md:text-[12px] shadow-xl backdrop-blur-md tabular-nums">
            {error ? (
              <span className="font-semibold text-[#fca5a5]">Error API: {error}</span>
            ) : loading ? (
              <span className="text-[#94a3b8]">{t.loading}</span>
            ) : (
              <>
                <div className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-[3px] bg-[#22c55e]" />
                  <span className="hidden sm:inline text-[#cbd5e1]">{t.v}</span>
                  <strong className="text-white">{counts.verde}</strong>
                </div>
                <div className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-[3px] bg-[#f59e0b]" />
                  <span className="hidden sm:inline text-[#cbd5e1]">{t.a}</span>
                  <strong className="text-white">{counts.amarillo}</strong>
                </div>
                <div className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-[3px] bg-[#ef4444]" />
                  <span className="hidden sm:inline text-[#cbd5e1]">{t.r}</span>
                  <strong className="text-white">{counts.rojo}</strong>
                </div>
              </>
            )}
          </div>

          {selectedPoint && selectedHourData && (
            <button
              type="button"
              onClick={() => setHudExpandedMobile((prev) => !prev)}
              className="pointer-events-auto md:hidden flex min-w-0 max-w-[52vw] items-center gap-1.5 rounded-[10px] border border-[rgba(148,163,184,0.25)] bg-[rgba(13,25,42,0.94)] px-2.5 py-1.5 text-[11.5px] font-bold text-[#f1f5f9] shadow-xl backdrop-blur-md"
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: NIVEL_COLORS[selectedHourData.nivel] }}
              />
              <span className="truncate">{selectedPoint.name}</span>
              <span className="shrink-0 text-[#38bdf8]">{hudExpandedMobile ? "✕" : "ⓘ"}</span>
            </button>
          )}
        </div>

        {/* Mobile Expanded HUD Drawer (flows cleanly inside top stack, never overlaps) */}
        {selectedPoint && selectedHourData && hudExpandedMobile && (
          <div className="pointer-events-auto md:hidden w-full max-w-[360px] self-end max-h-[46vh] overflow-y-auto hud-scroll rounded-[14px] border border-[rgba(148,163,184,0.25)] bg-[rgba(13,25,42,0.96)] p-3.5 shadow-2xl backdrop-blur-md flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[15px] font-bold text-white">{selectedPoint.name}</div>
                <div className="text-[11px] text-[#94a3b8]">
                  {selectedPoint.region} · {selectedPoint.country}
                </div>
              </div>
              <span
                className="shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase text-[#07111e]"
                style={{ backgroundColor: NIVEL_COLORS[selectedHourData.nivel] }}
              >
                {selectedHourData.nivel}
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              {plainReasons.map((r, i) => (
                <div
                  key={i}
                  className={`rounded-lg border-l-[3px] bg-[rgba(30,41,59,0.55)] px-2.5 py-1.5 text-[12px] text-[#e2e8f0] ${
                    r.lvl === "verde"
                      ? "border-l-[#22c55e]"
                      : r.lvl === "amarillo"
                      ? "border-l-[#f59e0b]"
                      : "border-l-[#ef4444]"
                  }`}
                >
                  {r.text}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              <div className="rounded-lg bg-[rgba(15,23,42,0.65)] p-2">
                <div className="text-[#94a3b8]">{t.wind}</div>
                <div className="font-bold text-white tabular-nums">
                  {selectedHourData.clasificacion.wind_speed_kmh ?? "—"} km/h
                </div>
                <div className="text-[10.5px] font-medium text-[#38bdf8] tabular-nums">
                  {selectedHourData.clasificacion.wind_speed_kmh != null
                    ? `${Math.round(selectedHourData.clasificacion.wind_speed_kmh / 1.852)} kt`
                    : "—"}
                </div>
              </div>
              <div className="rounded-lg bg-[rgba(15,23,42,0.65)] p-2">
                <div className="text-[#94a3b8]">{t.wave}</div>
                <div className="font-bold text-white tabular-nums">
                  {isSelectedLake
                    ? t.lakeBadge
                    : `${selectedHourData.clasificacion.wave_height_m ?? "—"} m`}
                </div>
              </div>
              <div className="rounded-lg bg-[rgba(15,23,42,0.65)] p-2">
                <div className="text-[#94a3b8]">{t.temp}</div>
                <div className="font-bold text-white tabular-nums">
                  {selectedHourData.clasificacion.sea_surface_temperature_c ?? "—"} °C
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[rgba(148,163,184,0.2)] pt-2 text-[11px] text-[#94a3b8] tabular-nums">
              <span>
                🆘 {t.emerg}:{" "}
                <strong className="text-[#fca5a5]">
                  {selectedPoint.country === "IT" ? "118" : "112"}
                </strong>
              </span>
              <span>
                {selectedPoint.latitude.toFixed(2)}°, {selectedPoint.longitude.toFixed(2)}°
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Floating Right Zone Inspector HUD (z-20, desktop md+) */}
      {selectedPoint && selectedHourData && (
        <aside className="pointer-events-auto fixed right-3 top-[116px] bottom-[106px] z-20 hidden md:flex w-[370px] flex-col gap-3 overflow-y-auto hud-scroll rounded-[14px] border border-[rgba(148,163,184,0.2)] bg-[rgba(13,25,42,0.94)] p-4 shadow-2xl backdrop-blur-md">
          <div>
            <h2 className="text-[18px] font-bold text-[#f1f5f9]">{selectedPoint.name}</h2>
            <p className="mt-0.5 text-[12px] text-[#94a3b8]">
              {selectedPoint.region} · {selectedPoint.country}
            </p>
          </div>

          <div
            className={`flex items-center justify-between rounded-[10px] border px-3 py-2.5 text-[13px] font-bold ${
              selectedHourData.nivel === "verde"
                ? "border-[rgba(34,197,94,0.45)] bg-[rgba(34,197,94,0.16)] text-[#86efac]"
                : selectedHourData.nivel === "amarillo"
                ? "border-[rgba(245,158,11,0.45)] bg-[rgba(245,158,11,0.16)] text-[#fcd34d]"
                : "border-[rgba(239,68,68,0.45)] bg-[rgba(239,68,68,0.16)] text-[#fca5a5]"
            }`}
          >
            <span>{t.st[selectedHourData.nivel]}</span>
            <span className="ml-2 shrink-0 text-[11px] font-semibold opacity-90 tabular-nums">
              {formatHourTag(currentTimestamp, selectedHour, t)}
            </span>
          </div>

          {/* Plain-language Reasons */}
          <div className="flex flex-col gap-2 rounded-[11px] border border-[rgba(148,163,184,0.2)] bg-[rgba(15,23,42,0.78)] p-3">
            <div className="text-[11.5px] font-bold uppercase tracking-wider text-[#e2e8f0]">
              {t.why}
            </div>
            <div className="flex flex-col gap-1.5">
              {plainReasons.map((r, i) => (
                <div
                  key={i}
                  className={`rounded-lg border-l-[3px] bg-[rgba(30,41,59,0.55)] px-2.5 py-2 text-[12.5px] leading-snug text-[#e2e8f0] ${
                    r.lvl === "verde"
                      ? "border-l-[#22c55e]"
                      : r.lvl === "amarillo"
                      ? "border-l-[#f59e0b]"
                      : "border-l-[#ef4444]"
                  }`}
                >
                  {r.text}
                </div>
              ))}
            </div>
          </div>

          {/* Interactive Info Flags */}
          <div>
            <div className="flex flex-wrap gap-1.5">
              {(["terral", "chop", "olas"] as GlossaryTopic[]).map((topic) => {
                const isOpen = openTopic === topic
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => setOpenTopic(isOpen ? null : topic)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                      isOpen
                        ? "border-[#38bdf8] bg-[rgba(56,189,248,0.25)] text-[#e0f2fe]"
                        : "border-[rgba(56,189,248,0.3)] bg-[rgba(56,189,248,0.12)] text-[#bae6fd] hover:bg-[rgba(56,189,248,0.25)]"
                    }`}
                  >
                    {t.flags[topic]}
                  </button>
                )
              })}
            </div>
            {openTopic && (
              <div className="mt-2 rounded-[9px] border border-[rgba(56,189,248,0.35)] bg-[rgba(12,34,61,0.88)] p-2.5 text-[12px] leading-relaxed text-[#e0f2fe]">
                <strong>{GLOSSARY[lang][openTopic].label}:</strong>{" "}
                {GLOSSARY[lang][openTopic].text}
              </div>
            )}
          </div>

          {/* 3-Column Compact Metrics */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-[9px] border border-[rgba(148,163,184,0.2)] bg-[rgba(15,23,42,0.65)] p-2.5">
              <div className="text-[10px] uppercase text-[#94a3b8]">{t.wind}</div>
              <div className="mt-0.5 text-[12.5px] font-bold text-[#f1f5f9] tabular-nums">
                {selectedHourData.clasificacion.wind_speed_kmh ?? "—"} km/h
                <span className="block text-[11px] font-medium text-[#38bdf8]">
                  {selectedHourData.clasificacion.wind_speed_kmh != null
                    ? `${Math.round(selectedHourData.clasificacion.wind_speed_kmh / 1.852)} kt`
                    : "—"}
                </span>
              </div>
            </div>
            <div className="rounded-[9px] border border-[rgba(148,163,184,0.2)] bg-[rgba(15,23,42,0.65)] p-2.5">
              <div className="text-[10px] uppercase text-[#94a3b8]">{t.wave}</div>
              <div className="mt-0.5 text-[13px] font-bold text-[#f1f5f9] tabular-nums">
                {isSelectedLake
                  ? t.lakeBadge
                  : `${selectedHourData.clasificacion.wave_height_m ?? "—"} m`}
              </div>
            </div>
            <div className="rounded-[9px] border border-[rgba(148,163,184,0.2)] bg-[rgba(15,23,42,0.65)] p-2.5">
              <div className="text-[10px] uppercase text-[#94a3b8]">{t.temp}</div>
              <div className="mt-0.5 text-[13px] font-bold text-[#f1f5f9] tabular-nums">
                {selectedHourData.clasificacion.sea_surface_temperature_c ?? "—"} °C
              </div>
            </div>
          </div>

          {/* Emergency & Coordinates Strip */}
          <div className="mt-auto flex items-center justify-between border-t border-[rgba(148,163,184,0.2)] pt-2.5 text-[12px] text-[#94a3b8] tabular-nums">
            <span>
              🆘 {t.emerg}:{" "}
              <strong className="text-[#fca5a5]">
                {selectedPoint.country === "IT" ? "118" : "112"}
              </strong>
            </span>
            <span>
              {selectedPoint.latitude.toFixed(2)}°, {selectedPoint.longitude.toFixed(2)}°
            </span>
          </div>
        </aside>
      )}

      {/* Floating Bottom 48h Windy-Style Timeline Bar (z-20) */}
      <div className="pointer-events-auto fixed bottom-2.5 left-2.5 right-2.5 md:bottom-3 md:left-3 md:right-[396px] z-20 flex flex-col gap-1.5 rounded-[14px] border border-[rgba(148,163,184,0.2)] bg-[rgba(10,20,34,0.94)] px-3 py-2 md:px-3.5 md:py-2.5 shadow-2xl backdrop-blur-md">
        <div className="flex sm:hidden items-center justify-between text-[11px]">
          <span className="font-semibold text-[#94a3b8]">
            {selectedHour < 24 ? t.today : t.tomorrow}
          </span>
          <span className="rounded-md border border-[rgba(56,189,248,0.35)] bg-[rgba(56,189,248,0.14)] px-2 py-0.5 font-bold text-[#e0f2fe] tabular-nums">
            {formatHourTag(currentTimestamp, selectedHour, t)}
          </span>
        </div>

        <div className="flex items-center gap-2.5 md:gap-3">
          <button
            type="button"
            onClick={() => setIsPlaying((prev) => !prev)}
            aria-label={isPlaying ? "Pause" : "Play"}
            className="flex h-[32px] w-[32px] md:h-[34px] md:w-[34px] shrink-0 items-center justify-center rounded-full border border-[#38bdf8] bg-[rgba(56,189,248,0.18)] text-[12px] md:text-[13px] font-bold text-[#e0f2fe] transition hover:bg-[rgba(56,189,248,0.32)]"
          >
            {isPlaying ? "⏸" : "▶"}
          </button>

          <div className="flex flex-1 flex-col gap-1 min-w-0">
            <div className="relative flex h-[18px] items-center">
              <div className="relative h-[6px] w-full rounded-full bg-[rgba(148,163,184,0.22)]">
                <div
                  className="pointer-events-none absolute inset-y-0 left-0 rounded-full"
                  style={{
                    width: `${progressPct}%`,
                    background: "linear-gradient(90deg, #38bdf8, #f59e0b)",
                  }}
                />
                <div
                  className="pointer-events-none absolute top-1/2 h-[14px] w-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] border-[#38bdf8] bg-white shadow-[0_0_10px_rgba(56,189,248,0.65)]"
                  style={{ left: `${progressPct}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={maxHourIndex}
                value={selectedHour}
                onChange={(e) => setSelectedHour(parseInt(e.target.value, 10))}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </div>

            <div
              className="grid items-center tabular-nums"
              style={{ gridTemplateColumns: `repeat(${hourTicks.length}, minmax(0, 1fr))` }}
            >
              {hourTicks.map((hIdx) => {
                const isActive = Math.abs(selectedHour - hIdx) <= 1
                const hourLabel = String(hIdx % 24).padStart(2, "0")
                return (
                  <button
                    key={hIdx}
                    type="button"
                    onClick={() => setSelectedHour(Math.min(hIdx, maxHourIndex))}
                    className={`rounded py-0.5 text-center text-[9px] sm:text-[10.5px] transition ${
                      hIdx === 24 ? "border-l border-[rgba(148,163,184,0.35)]" : ""
                    } ${
                      isActive
                        ? "bg-[rgba(56,189,248,0.14)] font-extrabold text-[#38bdf8]"
                        : "text-[#94a3b8] hover:bg-[rgba(148,163,184,0.12)] hover:text-[#f1f5f9]"
                    }`}
                  >
                    {hourLabel}
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-2 text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
              <span
                className={`border-l border-[rgba(148,163,184,0.25)] pl-1 ${
                  selectedHour < 24 ? "text-[#e0f2fe]" : ""
                }`}
              >
                {t.today} {day0Label ? `· ${day0Label}` : ""}
              </span>
              <span
                className={`border-l border-[rgba(148,163,184,0.25)] pl-1 ${
                  selectedHour >= 24 ? "text-[#e0f2fe]" : ""
                }`}
              >
                {t.tomorrow} {day1Label ? `· ${day1Label}` : ""}
              </span>
            </div>
          </div>

          <div className="hidden sm:block min-w-[112px] shrink-0 rounded-lg border border-[rgba(56,189,248,0.35)] bg-[rgba(56,189,248,0.14)] px-2.5 py-1.5 text-right text-[12px] font-bold text-[#e0f2fe] tabular-nums">
            {formatHourTag(currentTimestamp, selectedHour, t)}
          </div>
        </div>
      </div>

      {/* Map Hint Pill (z-20, subtle bottom-left above timeline on large screens) */}
      <div className="pointer-events-none fixed bottom-[106px] left-3 z-20 hidden lg:block rounded-lg border border-[rgba(148,163,184,0.2)] bg-[rgba(7,17,30,0.8)] px-2.5 py-1 text-[11px] text-[#94a3b8] backdrop-blur-sm">
        {t.hint}
      </div>
    </div>
  )
}
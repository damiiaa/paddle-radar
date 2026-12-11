"""
Cliente Open Meteo Marine + Forecast API para PaddleRadar.

Proporciona funciones para fetch de datos marinos y de viento en batch (múltiples
coordenadas en una petición) y clasificación del semáforo de 3 ramas.

Endpoints:
- marine-api.open-meteo.com/v1/marine (oleaje, período, swell, temperatura del mar)
- api.open-meteo.com/v1/forecast (viento a 10m, dirección y rachas)
- Soporte hasta 1000 coordenadas por petición (batch)
- Parámetro cell_selection=sea para celdas sobre mar
"""

import math
from typing import Any, Dict, List, Optional

import httpx

# Endpoints Open Meteo
OPEN_METEO_MARINE_URL = "https://marine-api.open-meteo.com/v1/marine"
OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"

MARINE_HOURLY_VARS = [
    "wave_height",              # Oleaje significativo (m)
    "wave_direction",           # Dirección oleaje (°)
    "wave_period",              # Período oleaje (s) - crítico para semáforo
    "swell_wave_height",        # Altura swell (m)
    "swell_wave_period",        # Período swell (s)
    "sea_surface_temperature",  # Temperatura superficie mar (°C)
]

WIND_HOURLY_VARS = [
    "wind_speed_10m",           # Viento 10m sobre mar (km/h)
    "wind_direction_10m",       # Dirección viento (°) - de dónde viene
    "wind_gusts_10m",           # Racha de viento (km/h)
]

DEFAULT_HOURLY_VARS = MARINE_HOURLY_VARS + WIND_HOURLY_VARS


def classify_semaforo(
    wave_height: float,
    wave_period: Optional[float],
    wind_speed: float,
    wind_direction: Optional[float],
    coast_normal_deg: Optional[float] = None,
    wind_gusts: Optional[float] = None,
    sea_surface_temperature: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Clasifica las condiciones marinas en semáforo verde/amarillo/rojo usando el algoritmo de 3 ramas.

    Nivel final = peor escenario entre:
    - Rama A: Viento (Total |v| y Deriva offshore v_off)
      - Rojo: |v| > 28 km/h O v_off > 15 km/h
      - Amarillo: |v| > 18 km/h O v_off > 5 km/h
      - Verde: resto
    - Rama B: Tamaño de Oleaje Absoluto
      - Rojo: H > 1.2 m
      - Amarillo: H > 0.6 m
      - Verde: H <= 0.6 m
    - Rama C: Peralte / Chop (solo si H > 0.3 m)
      - S = H / (1.56 * T^2)
      - Rojo: S > 0.08
      - Amarillo: S > 0.04
      - Verde: S <= 0.04
    """
    order = ["verde", "amarillo", "rojo"]

    def worst(*levels: str) -> str:
        return max(levels, key=lambda lvl: order.index(lvl))

    # -------------------------------------------------------
    # Rama A: Viento (Total y Deriva offshore "terral")
    # -------------------------------------------------------
    if coast_normal_deg is not None and wind_direction is not None and wind_speed:
        wind_blow_to = (wind_direction + 180.0) % 360.0
        angle_diff = math.radians(wind_blow_to - coast_normal_deg)
        v_off = max(0.0, wind_speed * math.cos(angle_diff))
    else:
        v_off = 0.0

    if v_off > 15 or wind_speed > 28:
        rama_a = "rojo"
    elif v_off > 5 or wind_speed > 18:
        rama_a = "amarillo"
    else:
        rama_a = "verde"

    # -------------------------------------------------------
    # Rama B: Tamaño de Oleaje Absoluto
    # -------------------------------------------------------
    if wave_height > 1.2:
        rama_b = "rojo"
    elif wave_height > 0.6:
        rama_b = "amarillo"
    else:
        rama_b = "verde"

    # -------------------------------------------------------
    # Rama C: Peralte (Inestabilidad / Chop)
    # -------------------------------------------------------
    steepness: Optional[float] = None
    if wave_height > 0.3 and wave_period is not None and wave_period > 0:
        steepness = wave_height / (1.56 * (wave_period ** 2))
        if steepness > 0.08:
            rama_c = "rojo"
        elif steepness > 0.04:
            rama_c = "amarillo"
        else:
            rama_c = "verde"
    else:
        rama_c = "verde"

    nivel_final = worst(rama_a, rama_b, rama_c)

    razones: List[str] = []
    if rama_a != "verde":
        razones.append(f"RamaA-viento:{rama_a}")
    if rama_b != "verde":
        razones.append(f"RamaB-oleaje:{rama_b}")
    if rama_c != "verde":
        razones.append(f"RamaC-peralte:{rama_c}")

    clasificacion = {
        "wave_height_m": round(wave_height, 2) if wave_height is not None else None,
        "wave_period_s": round(wave_period, 1) if wave_period is not None else None,
        "wind_speed_kmh": round(wind_speed, 1) if wind_speed is not None else None,
        "wind_direction": round(wind_direction, 1) if wind_direction is not None else None,
        "wind_gusts_kmh": round(wind_gusts, 1) if wind_gusts is not None else None,
        "coast_normal_deg": coast_normal_deg,
        "v_off_kmh": round(v_off, 2) if v_off is not None else None,
        "peralte_S": round(steepness, 3) if steepness is not None else None,
        "sea_surface_temperature_c": round(sea_surface_temperature, 1) if sea_surface_temperature is not None else None,
    }

    return {
        "nivel": nivel_final,
        "razones": razones,
        "clasificacion": clasificacion,
        "rama_a": rama_a,
        "rama_b": rama_b,
        "rama_c": rama_c,
    }


def fetch_marine_batch(
    lats: List[float],
    lons: List[float],
    variables: Optional[List[str]] = None,
    forecast_days: int = 7,
    cell_selection: str = "sea",
) -> List[Dict[str, Any]]:
    """
    Fetch marine and wind weather data from Open Meteo APIs in batch (up to 1000 coords).

    Marine endpoint returns wave/swell/SST; Forecast endpoint returns wind_speed_10m,
    wind_direction_10m, and wind_gusts_10m, which are merged per coordinate.
    """
    if len(lats) != len(lons):
        raise ValueError(f"lats y lons deben tener la misma longitud: {len(lats)} vs {len(lons)}")
    if not lats:
        return []
    if len(lats) > 1000:
        raise ValueError("Open Meteo batch soporta máximo 1000 coordenadas por petición")

    days = max(1, min(int(forecast_days), 7))

    if variables is None:
        marine_vars = list(MARINE_HOURLY_VARS)
        wind_vars = list(WIND_HOURLY_VARS)
    else:
        wind_set = set(WIND_HOURLY_VARS)
        marine_vars = [v for v in variables if v not in wind_set]
        wind_vars = [v for v in variables if v in wind_set]

    lat_str = ",".join(str(lat) for lat in lats)
    lon_str = ",".join(str(lon) for lon in lons)

    # Force IPv4 to avoid IPv6 unreachable/hang issues in container environments
    transport = httpx.HTTPTransport(local_address="0.0.0.0")

    try:
        with httpx.Client(timeout=30.0, transport=transport) as client:
            marine_results: List[Dict[str, Any]] = []
            if marine_vars:
                marine_params = {
                    "latitude": lat_str,
                    "longitude": lon_str,
                    "hourly": ",".join(marine_vars),
                    "cell_selection": cell_selection,
                    "forecast_days": str(days),
                }
                marine_resp = client.get(OPEN_METEO_MARINE_URL, params=marine_params)
                marine_resp.raise_for_status()
                raw_marine = marine_resp.json()
                marine_results = raw_marine if isinstance(raw_marine, list) else [raw_marine]

            wind_results: List[Dict[str, Any]] = []
            if wind_vars:
                wind_params = {
                    "latitude": lat_str,
                    "longitude": lon_str,
                    "hourly": ",".join(wind_vars),
                    "cell_selection": cell_selection,
                    "forecast_days": str(days),
                }
                wind_resp = client.get(OPEN_METEO_FORECAST_URL, params=wind_params)
                wind_resp.raise_for_status()
                raw_wind = wind_resp.json()
                wind_results = raw_wind if isinstance(raw_wind, list) else [raw_wind]

            if not marine_results:
                return wind_results

            for idx, m_item in enumerate(marine_results):
                if idx < len(wind_results):
                    w_hourly = wind_results[idx].get("hourly", {})
                    m_hourly = m_item.setdefault("hourly", {})
                    for w_var in wind_vars:
                        if w_var in w_hourly:
                            m_hourly[w_var] = w_hourly[w_var]
                    w_units = wind_results[idx].get("hourly_units", {})
                    m_units = m_item.setdefault("hourly_units", {})
                    for w_var in wind_vars:
                        if w_var in w_units:
                            m_units[w_var] = w_units[w_var]

            return marine_results
    except httpx.HTTPError as e:
        raise httpx.HTTPStatusError(
            f"Error fetching marine/wind data from Open Meteo: {e}",
            request=e.request,
            response=e.response,
        )


def parse_marine_batch_response(
    data: List[Dict[str, Any]],
    max_hours: int = 24,
    points_meta: Optional[List[Dict[str, Any]]] = None,
) -> List[Dict[str, Any]]:
    """
    Parsea la respuesta batch de Open Meteo y la convierte en una lista estructurada
    con clasificación semáforo por hora y metadatos de zona.
    """
    if not data:
        return []

    expected_vars = list(DEFAULT_HOURLY_VARS)
    results: List[Dict[str, Any]] = []

    for idx, coord_result in enumerate(data):
        meta = points_meta[idx] if (points_meta and idx < len(points_meta)) else {}

        lat = meta.get("lat", coord_result.get("latitude", 0))
        lon = meta.get("lon", coord_result.get("longitude", 0))
        coast_normal_deg = meta.get("coast_normal_deg")
        timezone = coord_result.get("timezone", "GMT")
        utc_offset = coord_result.get("utc_offset_seconds", 0)
        gen_time = coord_result.get("generationtime_ms", 0)

        hourly_data = coord_result.get("hourly", {})
        hourly_values: Dict[str, List[Any]] = {}
        for var_name in expected_vars:
            if var_name in hourly_data:
                values = hourly_data[var_name]
                var_values = (
                    values[:max_hours]
                    if len(values) >= max_hours
                    else values + [None] * (max_hours - len(values))
                )
                hourly_values[var_name] = var_values

        classified_hours: List[Dict[str, Any]] = []
        times = hourly_data.get("time", [])[:max_hours]

        for hour_idx in range(max_hours):
            wh = hourly_values.get("wave_height", [None] * max_hours)[hour_idx]
            wp = hourly_values.get("wave_period", [None] * max_hours)[hour_idx]
            ws = hourly_values.get("wind_speed_10m", [None] * max_hours)[hour_idx]
            wd = hourly_values.get("wind_direction_10m", [None] * max_hours)[hour_idx]
            wg = hourly_values.get("wind_gusts_10m", [None] * max_hours)[hour_idx]
            sst = hourly_values.get("sea_surface_temperature", [None] * max_hours)[hour_idx]

            hour_label = times[hour_idx] if hour_idx < len(times) else f"hour_{hour_idx}"

            classification = classify_semaforo(
                wave_height=wh if wh is not None else 0.0,
                wave_period=wp,
                wind_speed=ws if ws is not None else 0.0,
                wind_direction=wd,
                coast_normal_deg=coast_normal_deg,
                wind_gusts=wg,
                sea_surface_temperature=sst,
            )
            classification["hora"] = hour_label
            classified_hours.append(classification)

        results.append({
            "id": meta.get("id", f"pt-{idx}"),
            "name": meta.get("name", f"({lat:.2f}, {lon:.2f})"),
            "region": meta.get("region", ""),
            "country": meta.get("country", ""),
            "coast_normal_deg": coast_normal_deg,
            "latitude": lat,
            "longitude": lon,
            "timezone": timezone,
            "utc_offset_seconds": utc_offset,
            "generationtime_ms": gen_time,
            "hourly_values": hourly_values,
            "classified_hours": classified_hours,
        })

    return results


def test_connection() -> Dict[str, Any]:
    """Verifica conexión contra Open Meteo Marine + Forecast APIs."""
    test_lats = [39.57, 41.39]
    test_lons = [2.65, 2.17]

    raw_data = fetch_marine_batch(test_lats, test_lons, forecast_days=1)
    parsed = parse_marine_batch_response(
        raw_data,
        max_hours=24,
        points_meta=[
            {"id": "palma", "name": "Palma de Mallorca", "region": "Baleares", "country": "ES", "lat": 39.57, "lon": 2.65, "coast_normal_deg": 210.0},
            {"id": "barcelona", "name": "Barcelona", "region": "Cataluña", "country": "ES", "lat": 41.39, "lon": 2.17, "coast_normal_deg": 135.0},
        ],
    )

    return {
        "status": "ok",
        "locations_queried": f"{len(test_lats)} coords",
        "raw_results_returned": len(raw_data),
        "points_parsed": len(parsed),
        "hours_per_point": len(parsed[0]["classified_hours"]) if parsed else 0,
        "first_classification": parsed[0]["classified_hours"][0] if parsed and parsed[0]["classified_hours"] else None,
        "variables_disponibles": list(parsed[0]["hourly_values"].keys()) if parsed and parsed[0]["hourly_values"] else None,
    }


if __name__ == "__main__":
    print("=" * 60)
    print("PaddleRadar - Open Meteo Marine + Forecast API - Test")
    print("=" * 60)
    result = test_connection()
    print(f"Estado: {result['status']}")
    print(f"Puntos parseados: {result['points_parsed']}")
    print(f"Primera clasificación: {result['first_classification']}")
    print(f"Variables: {result['variables_disponibles']}")
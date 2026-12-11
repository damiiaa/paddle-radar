"""
Cliente Open Meteo Marine API para PaddleRadar.

Proporciona funciones para fetch de datos marinos en batch (múltiples coordenadas
en una sola petición) y clasificación del semáforo.

Endpoints:
- marine-api.open-meteo.com/v1/marine
- Soporte hasta 1000 coordenadas por petición (batch)
- Respuesta: lista de resultados, uno por coordenada solicitada
- Parámetro cell_selection=sea para celdas sobre mar
"""

import httpx
from typing import List, Dict, Any, Optional
from datetime import datetime, timedelta

# Configuración Open Meteo Marine
OPEN_METEO_MARINE_URL = "https://marine-api.open-meteo.com/v1/marine"

# Variables hourly por defecto para el semáforo
DEFAULT_HOURLY_VARS = [
    "wave_height",          # Oleaje significativo (m)
    "wave_direction",       # Dirección oleaje (°)
    "wave_period",          # Período oleaje (s) - crítico para semáforo
    "wind_speed_10m",       # Viento 10m sobre mar (km/h)
    "wind_direction_10m",   # Dirección viento (°)
    "wind_gusts_10m",       # Racha de viento (km/h)
    "swell_wave_height",    # Altura swell (m)
    "swell_wave_period",    # Período swell (s)
    "sea_surface_temperature",  # Temperatura superficie mar (°C)
]


def classify_semaforo(
    wave_height: float,
    wave_period: float,
    wind_speed: float,
    wind_direction: float,
    coast_normal_deg: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Clasifica las condiciones marinas en semáforo verde/amarillo/rojo usando el algoritmo mejorado.
    
    Tres ramas de evaluación combinadas (nivel final = peor escenario):
    
    Rama A: Viento (Total y Deriva)
    - Rojo: |v| > 28 km/h O v_off > 15 km/h
    - Amarillo: |v| > 18 km/h O v_off > 5 km/h
    - Verde: Todo lo demás
    
    Rama B: Tamaño de Oleaje Absoluto
    - Rojo: H > 1.2 m
    - Amarillo: H > 0.6 m
    - Verde: H ≤ 0.6 m
    
    Rama C: Peralte (Inestabilidad / Chop)
    - Solo se evalúa si H > 0.3 m
    - Rojo: S > 0.08 (olas muy escarpadas)
    - Amarillo: S > 0.04 (mar desordenado)
    - Verde: S ≤ 0.04 (swell tendido)
    
    Para ahora, coast_normal_deg = None, así que v_off = 0 y solo
    se usa wind_speed (módulo total) para Rama A.
    """
    
    import math
    
    # Helper: level ordering for "worst scenario"
    ORDER = ["verde", "amarillo", "rojo"]
    def worst(*levels):
        return max(levels, key=lambda l: ORDER.index(l))
    
    # -------------------------------------------------------
    # Rama A: Viento (Total y Deriva)
    # -------------------------------------------------------
    # Con coast_normal_deg = None, no podemos calcular v_off
    # Usamos solo el módulo total wind_speed
    v_off = 0  # Sin normal definida → no hay cálculo de deriva offshore
    
    if v_off > 15:
        rama_a = "rojo"
    elif v_off > 5:
        rama_a = "amarillo"
    elif wind_speed > 28:
        rama_a = "rojo"
    elif wind_speed > 18:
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
    # S = H / (1.56 * T^2) ≈ H / (1.56 * T²)
    # Solo si H > 0.3 m
    # -------------------------------------------------------
    if wave_height > 0.3 and wave_period is not None and wave_period > 0:
        S = wave_height / (1.56 * wave_period ** 2)
        if S > 0.08:
            rama_c = "rojo"
        elif S > 0.04:
            rama_c = "amarillo"
        else:
            rama_c = "verde"
    else:
        # H ≤ 0.3 m, o sin datos de periodo → peralte no molesta
        rama_c = "verde"
    
    # Nivel final: peor escenario de las tres ramas
    nivel_final = worst(rama_a, rama_b, rama_c)
    
    # Construir razones transparentes
    razones: List[str] = []
    if rama_a != "verde":
        razones.append(f"RamaA-viento:{rama_a}")
    if rama_b != "verde":
        razones.append(f"RamaB-oleaje:{rama_b}")
    if rama_c != "verde":
        razones.append(f"RamaC-peralte:{rama_c}")
    
    clasificacion = {
        "wave_height_m": round(wave_height, 2) if wave_height else None,
        "wave_period_s": round(wave_period, 1) if wave_period else None,
        "wind_speed_kmh": round(wind_speed, 1) if wind_speed else None,
        "wind_direction": wind_direction,
        "coast_normal_deg": coast_normal_deg,
        "v_off_kmh": round(v_off, 2) if v_off is not None else None,
        "peralte_S": round(wave_height / (1.56 * wave_period ** 2), 3) 
            if (wave_height > 0.3 and wave_period is not None and wave_period > 0) else None,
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
    variables: List[str] = None,
    forecast_days: int = 7,
    cell_selection: str = "sea",
) -> List[Dict[str, Any]]:
    """
    Fetch marine weather data from Open Meteo API for multiple locations in one batch.
    
    Esta es la función clave: permite consultar hasta 1000 coordenadas en una sola petición HTTP,
    lo que es esencial para renderizar un mapa con miles de celdas de grilla costera.
    
    Open Meteo returns a LIST of results, one per coordinate queried.
    
    Args:
        lats: Lista de coordenadas de latitud (ej. [41.0, 42.0, 43.0])
        lons: Lista de coordenadas de longitud (must match lats count)
        variables: Lista de variables hourly a solicitar (usa DEFAULT_HOURLY_VARS si None)
        forecast_days: Días de previsión (1-8, default 7)
        cell_selection: 'sea' o 'land' - qué celda del modelo usar
    
    Returns:
        Lista de diccionarios, uno por cada coordenada solicitada, cada uno con:
        - latitude, longitude: las coordenadas solicitadas
        - hourly_units: unidades de cada variable
        - hourly: dict con arrays de tiempos y valores para cada variable
        - timezone: zona horaria
        - generationtime_ms: tiempo de generación (ms)
    
    Raises:
        httpx.HTTPStatusError: Si la petición falla
        ValueError: Si lats y lons tienen distinto largo
    """
    if variables is None:
        variables = DEFAULT_HOURLY_VARS.copy()
    
    if len(lats) != len(lons):
        raise ValueError(f"lats y lons deben tener la misma longitud: {len(lats)} vs {len(lons)}")
    
    if len(lats) > 1000:
        raise ValueError("Open Meteo batch soporta máximo 1000 coordenadas por petición")
    
    # Build API request parameters
    params = {
        "latitude": ",".join(str(lat) for lat in lats),
        "longitude": ",".join(str(lon) for lon in lons),
        "hourly": ",".join(variables),
        "cell_selection": cell_selection,
        "forecast_days": str(forecast_days),
    }
    
    try:
        with httpx.Client(timeout=30.0) as client:
            response = client.get(OPEN_METEO_MARINE_URL, params=params)
            response.raise_for_status()
            # Open Meteo devuelve una LISTA de resultados, uno por coordenada
            result = response.json()
            if not isinstance(result, list):
                # Fallback: si devuelve un dict único, lo envolvemos en lista
                result = [result]
            return result
    except httpx.HTTPError as e:
        # En caso de error, relanzar con más contexto
        raise httpx.HTTPStatusError(
            f"Error fetching marine data from Open Meteo: {e}",
            request=e.request,
            response=e.response,
        )


def parse_marine_batch_response(
    data: List[Dict[str, Any]], 
    max_hours: int = 24
) -> List[Dict[str, Any]]:
    """
    Parse la respuesta batch de Open Meteo y la convierte en una lista estructurada
    lista para el clasificación semáforo.
    
    Args:
        data: Lista raw de la respuesta JSON de Open Meteo (output de fetch_marine_batch)
        max_hours: Número máximo de horas a procesar (default: 24 para dashboard)
    
    Returns:
        Lista de diccionarios procesados, uno por cada coordenada, cada uno con:
        - latitude, longitude: coordenadas
        - hourly: dict con arrays de valores para las próximas max_hours horas
        - classified_hours: lista de clasificaciones semáforo por hora (24h)
    """
    if not data:
        return []
    
    # Cada elemento de data es un dict con: latitude, longitude, hourly, timezone, etc.
    expected_vars = ["wave_height", "wave_direction", "wave_period", 
                     "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m",
                     "swell_wave_height", "swell_wave_period", "sea_surface_temperature"]
    
    results = []
    
    for coord_result in data:
        # coord_result es un dict con: latitude, longitude, hourly_units, hourly, timezone, etc.
        lat = coord_result.get("latitude", 0)
        lon = coord_result.get("longitude", 0)
        timezone = coord_result.get("timezone", "GMT")
        utc_offset = coord_result.get("utc_offset_seconds", 0)
        gen_time = coord_result.get("generationtime_ms", 0)
        
        # Extraer arrays de variables para las próximas max_hours horas
        hourly_data = coord_result.get("hourly", {})
        
        # Tomar solo las primeras max_hours valores de cada variable
        hourly_values = {}
        for var_name in expected_vars:
            if var_name in hourly_data:
                values = hourly_data[var_name]
                # Tomar solo las primeras max_hours valores
                var_values = values[:max_hours] if len(values) >= max_hours else values + [None] * (max_hours - len(values))
                hourly_values[var_name] = var_values
        
        # Clasificar cada hora para el semáforo
        classified_hours = []
        times = hourly_data.get("time", [])[:max_hours]
        
        for hour_idx in range(max_hours):
            wh = hourly_values.get("wave_height", [None] * max_hours)[hour_idx] if hourly_values else None
            wp = hourly_values.get("wave_period", [None] * max_hours)[hour_idx] if hourly_values else None
            ws = hourly_values.get("wind_speed_10m", [None] * max_hours)[hour_idx] if hourly_values else None
            wd = hourly_values.get("wind_direction_10m", [None] * max_hours)[hour_idx] if hourly_values else None
            
            # Determinar normal de costa - placeholder
            # TODO: En producción, calcularíamos la normal de costa real desde shapefile de costa
            # Por ahora usamos None y el algoritmo usará valores por defecto internos
            default_coast_normal = None
            
            # Obtener la etiqueta de hora
            hour_label = times[hour_idx] if hour_idx < len(times) else f"hour_{hour_idx}"
            
            classification = classify_semaforo(
                wave_height=wh if wh is not None else 0,
                wave_period=wp,
                wind_speed=ws if ws is not None else 0,
                wind_direction=wd,
                coast_normal_deg=default_coast_normal,
            )
            classification["hora"] = hour_label
            classified_hours.append(classification)
        
        results.append({
            "latitude": lat,
            "longitude": lon,
            "timezone": timezone,
            "utc_offset_seconds": utc_offset,
            "generationtime_ms": gen_time,
            "hourly_values": hourly_values,  # Para referencia rápida
            "classified_hours": classified_hours,  # Lista de clasificaciones semáforo por hora
        })
    
    return results


def test_connection() -> Dict[str, Any]:
    """
    Hace una petición de prueba a Open Meteo para verificar que la API está accesible.
    
    Returns:
        Diccionario con información de la conexión y primeras clasificaciones
    """
    # Probar con 2 coordenadas cerca de Mallorca para verificar batch
    test_lats = [39.7, 40.0]  # cerca de Mallorca y un poco al norte
    test_lons = [2.8, 3.0]
    
    raw_data = fetch_marine_batch(test_lats, test_lons, forecast_days=1)
    
    # Parsear los resultados
    parsed = parse_marine_batch_response(raw_data, max_hours=24)
    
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
    # Modo prueba: hacer petición de prueba y mostrar resultados
    print("=" * 60)
    print("PaddleRadar - Open Meteo Marine API - Test Connection")
    print("=" * 60)
    
    result = test_connection()
    print(f"\nEstado: {result['status']}")
    print(f"Coordenadas consultadas: {result['locations_queried']}")
    print(f"Resultados retornados: {result['raw_results_returned']}")
    print(f"Puntos parseados: {result['points_parsed']}")
    print(f"Horas clasificadas por punto: {result['hours_per_point']}")
    
    if result["first_classification"]:
        fc = result["first_classification"]
        print(f"\nPrimera clasificación semáforo:")
        print(f"  Nivel: {fc['nivel']}")
        print(f"  Razones: {fc['razones']}")
        print(f"  Hora: {fc['hora']}")
        print(f"  Datos: {fc['clasificacion']}")
    
    if result["variables_disponibles"]:
        print(f"\nVariables disponibles por hora: {result['variables_disponibles']}")
    
    print("\n" + "=" * 60)
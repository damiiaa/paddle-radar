import json
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.api.open_meteo import fetch_marine_batch, parse_marine_batch_response
from app.core.grid import get_coastal_points
from app.data.zones import EMERGENCY_NUMBERS, get_all_zones

app = FastAPI(
    title="PaddleRadar API",
    description="Interactive paddle surf safety map - traffic light conditions for coastal zones",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory TTL cache (300 seconds) keyed by (country, mode, bbox, resolution, hours)
CACHE_TTL_SECONDS = 300
_conditions_cache: Dict[Tuple[Optional[str], str, Optional[str], Optional[float], int], Tuple[float, Dict[str, Any]]] = {}

_SEA_ZONES_PATH = Path(__file__).resolve().parent / "data" / "coastal_sea_zones.geojson"
_SEA_ZONES_GEOJSON: Optional[Dict[str, Any]] = None


def _load_sea_zones_geojson() -> Dict[str, Any]:
    global _SEA_ZONES_GEOJSON
    if _SEA_ZONES_GEOJSON is None:
        with open(_SEA_ZONES_PATH, "r", encoding="utf-8") as f:
            _SEA_ZONES_GEOJSON = json.load(f)
    return _SEA_ZONES_GEOJSON


@app.get("/")
async def root():
    return {"message": "PaddleRadar API active", "version": "0.2.0"}


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/api/zones")
async def get_zones(country: Optional[str] = None) -> Dict[str, Any]:
    """Devuelve las zonas costeras curadas de España e Italia y los números de emergencia."""
    zones = get_all_zones(country)
    return {
        "success": True,
        "count": len(zones),
        "zones": zones,
        "emergency_numbers": EMERGENCY_NUMBERS,
    }


@app.get("/api/sea-zones")
async def get_sea_zones(country: Optional[str] = None) -> Dict[str, Any]:
    """Devuelve los polígonos de mar costero sombreados (Natural Earth 10m) para España e Italia."""
    geojson = _load_sea_zones_geojson()
    if country and country.strip().upper() not in ("", "ALL"):
        code = country.strip().upper()
        return {
            "type": "FeatureCollection",
            "features": [f for f in geojson["features"] if f["properties"].get("country") == code],
        }
    return geojson


@app.get("/api/conditions")
async def get_conditions(
    country: Optional[str] = None,
    mode: str = "combined",
    bbox: Optional[str] = None,
    resolution: Optional[float] = None,
    hours: int = 24,
) -> Dict[str, Any]:
    """
    Obtiene las condiciones semáforo para zonas costeras de España e Italia.

    Parámetros:
    - country: 'ES', 'IT', o None/'ALL' para ambos países
    - mode: 'combined' (default: zonas + grilla), 'zones', o 'grid'
    - bbox: bounding box opcional "lat_min,lon_min,lat_max,lon_max"
    - resolution: resolución de grilla en grados para bbox (default 0.05)
    - hours: horas hacia adelante para previsión (1..168, default 24)
    """
    if hours < 1 or hours > 168:
        raise HTTPException(status_code=400, detail="hours debe estar entre 1 y 168")

    if mode not in ("combined", "zones", "grid"):
        raise HTTPException(status_code=400, detail="mode debe ser 'combined', 'zones' o 'grid'")

    norm_country = country.strip().upper() if country else None
    cache_key = (norm_country, mode, bbox, resolution, hours)
    now_ts = time.monotonic()

    cached = _conditions_cache.get(cache_key)
    if cached and (now_ts - cached[0]) < CACHE_TTL_SECONDS:
        return cached[1]

    try:
        parsed_bbox: Optional[Dict[str, float]] = None
        if bbox:
            try:
                parts = [float(p.strip()) for p in bbox.split(",")]
                if len(parts) != 4:
                    raise ValueError("bbox debe tener 4 valores: lat_min,lon_min,lat_max,lon_max")
                parsed_bbox = {
                    "lat_min": parts[0],
                    "lon_min": parts[1],
                    "lat_max": parts[2],
                    "lon_max": parts[3],
                }
            except ValueError as e:
                raise HTTPException(status_code=400, detail=str(e))

        points = get_coastal_points(
            mode=mode,
            country=norm_country,
            bbox=parsed_bbox,
            resolution_deg=resolution,
        )

        if not points:
            raise HTTPException(status_code=400, detail="No se encontraron puntos costeros para los filtros indicados")

        lats = [p["lat"] for p in points]
        lons = [p["lon"] for p in points]
        forecast_days = max(1, min((hours + 23) // 24, 7))

        marine_data = fetch_marine_batch(
            lats=lats,
            lons=lons,
            forecast_days=forecast_days,
            cell_selection="sea",
        )

        classified = parse_marine_batch_response(
            marine_data,
            max_hours=hours,
            points_meta=points,
        )

        res_deg = resolution or 0.05
        payload: Dict[str, Any] = {
            "success": True,
            "grid_info": {
                "mode": mode,
                "country": norm_country or "ALL",
                "resolution_deg": res_deg,
                "total_points": len(classified),
                "coordinates": [
                    {
                        "id": p["id"],
                        "name": p["name"],
                        "region": p["region"],
                        "country": p["country"],
                        "lat": p["latitude"],
                        "lon": p["longitude"],
                        "coast_normal_deg": p["coast_normal_deg"],
                    }
                    for p in classified
                ],
                "hours": hours,
            },
            "emergency_numbers": EMERGENCY_NUMBERS,
            "conditions": classified,
            "metadata": {
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "api_source": "open-meteo-marine+forecast",
                "forecast_days": forecast_days,
                "cache_ttl_seconds": CACHE_TTL_SECONDS,
            },
        }

        _conditions_cache[cache_key] = (now_ts, payload)
        return payload

    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")
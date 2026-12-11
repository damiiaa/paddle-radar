"""
Generador de grilla costera para PaddleRadar.
Combina zonas curadas de España e Italia (zones.py) con puntos de grilla costera
a intervalos regulares y sus ángulos normales de costa (`coast_normal_deg`).
"""

import json
import math
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.data.zones import ITALY_ZONES, SPAIN_ZONES, get_all_zones

# Coordenadas aproximadas de puntos cada ~0.05°-0.2° a lo largo de la costa española
# con normal de costa (dirección hacia el mar: 0=N, 90=E, 180=S, 270=W)
SPAIN_COAST_APPROX: Dict[str, Any] = {
    "description": "Coordenadas aproximadas a lo largo de la costa española con normal costera",
    "grid_resolution_deg": 0.05,
    "points": [
        # Galicia (NW)
        {"id": "grid-galicia-ferrol", "name": "Ferrol / Costa Ártabra", "lat": 43.50, "lon": -8.40, "region": "Galicia", "country": "ES", "coast_normal_deg": 310.0},
        {"id": "grid-galicia-coruna", "name": "A Coruña / Costa da Morte", "lat": 43.30, "lon": -8.50, "region": "Galicia", "country": "ES", "coast_normal_deg": 300.0},
        {"id": "grid-galicia-finisterre", "name": "Fisterra", "lat": 42.90, "lon": -9.27, "region": "Galicia", "country": "ES", "coast_normal_deg": 270.0},
        {"id": "grid-galicia-vigo", "name": "Rías Baixas / Vigo", "lat": 42.23, "lon": -8.85, "region": "Galicia", "country": "ES", "coast_normal_deg": 280.0},

        # Principado de Asturias
        {"id": "grid-asturias-aviles", "name": "Avilés / Cabo Peñas", "lat": 43.68, "lon": -5.85, "region": "Asturias", "country": "ES", "coast_normal_deg": 0.0},
        {"id": "grid-asturias-llanes", "name": "Llanes", "lat": 43.43, "lon": -4.75, "region": "Asturias", "country": "ES", "coast_normal_deg": 0.0},

        # Cantabria
        {"id": "grid-cantabria-suances", "name": "Suances / San Vicente", "lat": 43.45, "lon": -4.10, "region": "Cantabria", "country": "ES", "coast_normal_deg": 0.0},
        {"id": "grid-cantabria-laredo", "name": "Laredo / Santoña", "lat": 43.43, "lon": -3.45, "region": "Cantabria", "country": "ES", "coast_normal_deg": 0.0},

        # País Vasco
        {"id": "grid-euskadi-zarautz", "name": "Zarautz / Donostia", "lat": 43.30, "lon": -2.17, "region": "País Vasco", "country": "ES", "coast_normal_deg": 350.0},
        {"id": "grid-euskadi-sopela", "name": "Sopela / Plentzia", "lat": 43.40, "lon": -2.99, "region": "País Vasco", "country": "ES", "coast_normal_deg": 330.0},

        # Cataluña
        {"id": "grid-catalunya-costabrava", "name": "Costa Brava (L'Escala)", "lat": 42.15, "lon": 3.15, "region": "Cataluña", "country": "ES", "coast_normal_deg": 90.0},
        {"id": "grid-catalunya-palamos", "name": "Palamós / Begur", "lat": 41.90, "lon": 3.20, "region": "Cataluña", "country": "ES", "coast_normal_deg": 115.0},
        {"id": "grid-catalunya-mataro", "name": "Maresme / Mataró", "lat": 41.52, "lon": 2.47, "region": "Cataluña", "country": "ES", "coast_normal_deg": 135.0},
        {"id": "grid-catalunya-tarragona", "name": "Tarragona / Salou", "lat": 41.07, "lon": 1.15, "region": "Cataluña", "country": "ES", "coast_normal_deg": 145.0},

        # Comunidad Valenciana
        {"id": "grid-valencia-castellon", "name": "Castellón / Benicàssim", "lat": 40.04, "lon": 0.08, "region": "Comunidad Valenciana", "country": "ES", "coast_normal_deg": 110.0},
        {"id": "grid-valencia-gandia", "name": "Gandia / Cullera", "lat": 39.00, "lon": -0.15, "region": "Comunidad Valenciana", "country": "ES", "coast_normal_deg": 75.0},
        {"id": "grid-valencia-torrevieja", "name": "Torrevieja", "lat": 37.98, "lon": -0.66, "region": "Comunidad Valenciana", "country": "ES", "coast_normal_deg": 100.0},

        # Baleares (Mallorca)
        {"id": "grid-baleares-alcudia", "name": "Bahía de Alcúdia", "lat": 39.83, "lon": 3.15, "region": "Baleares", "country": "ES", "coast_normal_deg": 45.0},
        {"id": "grid-baleares-cala-millor", "name": "Cala Millor (Levante)", "lat": 39.60, "lon": 3.40, "region": "Baleares", "country": "ES", "coast_normal_deg": 110.0},
        {"id": "grid-baleares-soller", "name": "Sóller / Tramuntana", "lat": 39.80, "lon": 2.68, "region": "Baleares", "country": "ES", "coast_normal_deg": 315.0},

        # Andalucía
        {"id": "grid-andalucia-nerja", "name": "Nerja / Maro", "lat": 36.74, "lon": -3.86, "region": "Andalucía", "country": "ES", "coast_normal_deg": 170.0},
        {"id": "grid-andalucia-marbella", "name": "Marbella / Estepona", "lat": 36.49, "lon": -4.89, "region": "Andalucía", "country": "ES", "coast_normal_deg": 165.0},

        # Canarias
        {"id": "grid-canarias-grancanaria", "name": "Gran Canaria (Las Canteras)", "lat": 28.14, "lon": -15.44, "region": "Canarias", "country": "ES", "coast_normal_deg": 330.0},
        {"id": "grid-canarias-fuerteventura", "name": "Fuerteventura (Corralejo)", "lat": 28.74, "lon": -13.86, "region": "Canarias", "country": "ES", "coast_normal_deg": 45.0},
    ],
}


def _normalize_zone_point(zone: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": zone["id"],
        "name": zone["name"],
        "region": zone.get("region", ""),
        "country": zone.get("country", "ES"),
        "lat": float(zone["latitude"]),
        "lon": float(zone["longitude"]),
        "coast_normal_deg": zone.get("coast_normal_deg"),
    }


def _nearest_zone(lat: float, lon: float, zones: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not zones:
        return None
    return min(zones, key=lambda z: math.hypot(lat - z["latitude"], lon - z["longitude"]))


def generate_coastal_grid(
    resolution_deg: float = 0.05,
    bbox: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """
    Genera una grilla regular de puntos dentro de un bounding box.
    """
    if bbox:
        lat_min = float(bbox.get("lat_min", 27.0))
        lat_max = float(bbox.get("lat_max", 43.9))
        lon_min = float(bbox.get("lon_min", -10.0))
        lon_max = float(bbox.get("lon_max", 3.5))
    else:
        lat_min, lat_max = 27.0, 43.9
        lon_min, lon_max = -10.0, 3.5

    points: List[Dict[str, Any]] = []
    lat = lat_min
    while lat <= lat_max + 1e-9:
        lon = lon_min
        while lon <= lon_max + 1e-9:
            points.append({
                "lat": round(lat, 4),
                "lon": round(lon, 4),
                "resolution_m": round(resolution_deg * 111320 * math.cos(math.radians(lat))),
                "grid_index": len(points),
            })
            lon += resolution_deg
        lat += resolution_deg

    return points


def generate_ibiza_mallorca_grid(
    resolution_deg: float = 0.05,
) -> List[Dict[str, Any]]:
    """
    Genera grilla específica para Mallorca e Ibiza.
    """
    lat_min, lat_max = 38.7, 40.4
    lon_min, lon_max = 1.0, 4.5

    points: List[Dict[str, Any]] = []
    lat = lat_min
    while lat <= lat_max + 1e-9:
        lon = lon_min
        while lon <= lon_max + 1e-9:
            points.append({
                "lat": round(lat, 4),
                "lon": round(lon, 4),
                "resolution_m": round(resolution_deg * 111320 * math.cos(math.radians(lat))),
                "grid_index": len(points),
                "region": "Baleares",
            })
            lon += resolution_deg
        lat += resolution_deg

    center_lat, center_lon = 39.7, 3.2
    points.sort(key=lambda p: math.hypot(p["lat"] - center_lat, p["lon"] - center_lon))
    return points


def get_coastal_points(
    mode: str = "combined",
    country: Optional[str] = None,
    bbox: Optional[Dict[str, float]] = None,
    resolution_deg: Optional[float] = None,
) -> List[Dict[str, Any]]:
    """
    Devuelve la lista de puntos costeros con metadatos y `coast_normal_deg`.

    Modes:
    - "combined" (default): zonas curadas de `zones.py` + puntos adicionales de `SPAIN_COAST_APPROX`
      separados al menos 0.15° de cualquier zona existente.
    - "zones": solo zonas curadas de `zones.py`.
    - "grid": solo puntos de `SPAIN_COAST_APPROX` (España).
    Si se proporciona `bbox`, genera una grilla regular acotada (<= 150 puntos)
    heredando región/país/normal de la zona más cercana.
    """
    all_reference_zones = get_all_zones(None)

    if bbox is not None:
        lat_min = float(bbox["lat_min"])
        lon_min = float(bbox["lon_min"])
        lat_max = float(bbox["lat_max"])
        lon_max = float(bbox["lon_max"])
        if lat_min > lat_max or lon_min > lon_max:
            raise ValueError("bbox inválido: lat_min/lon_min deben ser menores o iguales que lat_max/lon_max")

        step = float(resolution_deg) if resolution_deg and resolution_deg > 0 else 0.05
        # Auto-ajustar paso para no exceder 150 puntos en la grilla bbox
        lat_span = max(lat_max - lat_min, 0.0)
        lon_span = max(lon_max - lon_min, 0.0)
        while True:
            n_lat = int(math.floor(lat_span / step)) + 1
            n_lon = int(math.floor(lon_span / step)) + 1
            if n_lat * n_lon <= 150 or step >= 5.0:
                break
            step *= 1.25

        raw_points = generate_coastal_grid(resolution_deg=step, bbox=bbox)
        enriched: List[Dict[str, Any]] = []
        for idx, pt in enumerate(raw_points):
            nearest = _nearest_zone(pt["lat"], pt["lon"], all_reference_zones)
            enriched.append({
                "id": f"bbox-{idx}",
                "name": f"Grid ({pt['lat']:.2f}, {pt['lon']:.2f})",
                "region": nearest["region"] if nearest else "Custom",
                "country": nearest["country"] if nearest else (country or "ES").upper(),
                "lat": pt["lat"],
                "lon": pt["lon"],
                "coast_normal_deg": nearest["coast_normal_deg"] if nearest else None,
            })
        return enriched

    norm_country = country.strip().upper() if country else None
    include_spain = norm_country in (None, "", "ALL", "ES")

    if mode == "zones":
        return [_normalize_zone_point(z) for z in get_all_zones(norm_country)]

    if mode == "grid":
        if not include_spain:
            return []
        return [dict(p) for p in SPAIN_COAST_APPROX["points"]]

    # mode == "combined" (default): cargar grilla densa de 348 puntos si está disponible
    dense_path = Path(__file__).resolve().parent.parent / "data" / "dense_grid_points.json"
    if dense_path.exists():
        with open(dense_path, "r", encoding="utf-8") as f:
            dense_pts: List[Dict[str, Any]] = json.load(f)
        if norm_country and norm_country != "ALL":
            return [p for p in dense_pts if p.get("country") == norm_country]
        return dense_pts

    combined: List[Dict[str, Any]] = [_normalize_zone_point(z) for z in get_all_zones(norm_country)]

    if include_spain:
        for gp in SPAIN_COAST_APPROX["points"]:
            too_close = any(
                math.hypot(gp["lat"] - existing["lat"], gp["lon"] - existing["lon"]) < 0.15
                for existing in combined
            )
            if not too_close:
                combined.append(dict(gp))

    return combined
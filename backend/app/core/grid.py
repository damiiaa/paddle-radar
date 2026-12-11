"""
Generador de grilla costera para PaddleRadar.
Define puntos a lo largo de la costa de España/Mallorca a intervalos regulares.
"""

import json
from typing import List, Dict, Any, Optional
import math

# Coordenadas aproximadas de la costa de España en grados
# Resolución: 0.05° ≈ 5 km

# Coordenadas de muestra para la costa española (solo borde marítimo aproximado)
# En un proyecto real, estos vendrían de un shapefile de la costa de OpenStreetMap
SPAIN_COAST_APPROX = {
    "description": "Coordenadas aproximadas de puntos cada 0.05° a lo largo de la costa española",
    "grid_resolution_deg": 0.05,
    "points": [
        # Galicia (NW)
        {"lat": 43.50, "lon": -8.40, "region": "Galicia"},
        {"lat": 43.30, "lon": -8.50, "region": "Galicia"},
        {"lat": 43.10, "lon": -8.60, "region": "Galicia"},
        {"lat": 42.90, "lon": -8.70, "region": "Galicia"},

        # Principado de Asturias
        {"lat": 43.68, "lon": -6.03, "region": "Asturias"},
        {"lat": 43.50, "lon": -5.80, "region": "Asturias"},
        {"lat": 43.32, "lon": -5.60, "region": "Asturias"},

        # Cantabria
        {"lat": 43.45, "lon": -4.10, "region": "Cantabria"},
        {"lat": 43.30, "lon": -4.30, "region": "Cantabria"},

        # País Vasco
        {"lat": 43.25, "lon": -3.00, "region": "País Vasco"},
        {"lat": 43.10, "lon": -2.80, "region": "País Vasco"},
        {"lat": 42.95, "lon": -2.60, "region": "País Vasco"},

        # Costa Cantábrica este
        {"lat": 43.35, "lon": -3.50, "region": "Cantabria"},

        # Cataluña
        {"lat": 42.15, "lon": 3.15, "region": "Cataluña"},
        {"lat": 41.90, "lon": 3.30, "region": "Cataluña"},
        {"lat": 41.65, "lon": 3.50, "region": "Cataluña"},
        {"lat": 41.30, "lon": 3.00, "region": "Cataluña"},

        # Comunidad Valenciana
        {"lat": 39.45, "lon": -0.30, "region": "Valencia"},
        {"lat": 39.00, "lon": -0.50, "region": "Valencia"},
        {"lat": 38.55, "lon": -0.80, "region": "Valencia"},

        # Baleares (Mallorca)
        {"lat": 39.60, "lon": 2.95, "region": "Baleares-Mallorca"},
        {"lat": 39.80, "lon": 3.20, "region": "Baleares-Mallorca"},
        {"lat": 39.95, "lon": 3.10, "region": "Baleares-Mallorca"},
        {"lat": 40.10, "lon": 2.80, "region": "Baleares-Mallorca"},
        {"lat": 40.30, "lon": 2.50, "region": "Baleares-Mallorca"},

        # Andalusia (Costa del Sol, etc.)
        {"lat": 36.70, "lon": -5.50, "region": "Andalucía"},
        {"lat": 36.50, "lon": -4.80, "region": "Andalucía"},
        {"lat": 36.30, "lon": -4.20, "region": "Andalucía"},
        {"lat": 36.10, "lon": -3.50, "region": "Andalucía"},

        # Canarias (isla más grande)
        {"lat": 28.10, "lon": -16.30, "region": "Canarias"},
        {"lat": 28.30, "lon": -16.10, "region": "Canarias"},
        {"lat": 28.50, "lon": -15.90, "region": "Canarias"},
    ]
}


def generate_coastal_grid(
    resolution_deg: float = 0.05,
    bbox: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """
    Genera una grilla de puntos a lo largo de la costa.
    
    Args:
        resolution_deg: Resolución en grados (0.05 ≈ 5 km)
        bbox: Bounding box opcional {lat_min, lat_max, lon_min, lon_max}
    
    Returns:
        Lista de diccionarios con lat/lon de puntos costeros
    """
    if bbox:
        lat_min = bbox.get("lat_min", 27.0)  # Mínimo para España/Canarias
        lat_max = bbox.get("lat_max", 43.9)  # Máximo para Galicia
        lon_min = bbox.get("lon_min", -10.0)  # Atlántico
        lon_max = bbox.get("lon_max", 3.5)   # Mediterráneo
    else:
        # Bounding box para España y Baleares
        lat_min, lat_max = 27.0, 43.9
        lon_min, lon_max = -10.0, 3.5
    
    points = []
    
    # Generar grilla regular
    lat = lat_min
    while lat <= lat_max:
        lon = lon_min
        while lon <= lon_max:
            # Verificar si el punto está "cerca" de la costa
            # Para simplificar, incluimos todos los puntos en el bbox marítimo
            # En producción, filtraríamos con shapefile de costa
            is_coastal = True  # Placeholder - en realidad comprobaríamos con OS data
            
            if is_coastal:
                points.append({
                    "lat": round(lat, 4),
                    "lon": round(lon, 4),
                    "resolution_m": round(resolution_deg * 111320 * math.cos(math.radians(lat))),  # aprox metros
                    "grid_index": len(points),
                })
            
            lon += resolution_deg
        lat += resolution_deg
    
    return points


def generate_ibiza_mallorca_grid(
    resolution_deg: float = 0.05,
) -> List[Dict[str, Any]]:
    """
    Genera grilla específica para Mallorca e Ibiza a resolución más alta.
    """
    # Bounding box para Baleares
    lat_min, lat_max = 38.7, 40.4
    lon_min, lon_max = 1.0, 4.5
    
    points = []
    lat = lat_min
    while lat <= lat_max:
        lon = lon_min
        while lon <= lon_max:
            points.append({
                "lat": round(lat, 4),
                "lon": round(lon, 4),
                "resolution_m": round(resolution_deg * 111320 * math.cos(math.radians(lat))),
                "grid_index": len(points),
                "region": "Baleares",
            })
            lon += resolution_deg
        lat += resolution_deg
    
    # Ordenar por proximidad a Mallorca (centro: ~39.7, 3.2)
    center_lat, center_lon = 39.7, 3.2
    points.sort(key=lambda p: math.hypot(p["lat"] - center_lat, p["lon"] - center_lon))
    
    return points


if __name__ == "__main__":
    # Generar y mostrar muestra de la grilla
    print("=== Grilla costera España (resolución 0.05°) ===")
    grid = generate_coastal_grid()
    print(f"Total puntos: {len(grid)}")
    print("\nPrimeros 10 puntos:")
    for p in grid[:10]:
        print(f"  {p['grid_index']:3d}. lat={p['lat']:6.3f}, lon={p['lon']:6.3f} ({p['resolution_m']:4.0f} m)")
    
    print("\n=== Grilla Mallorca/Baleares (resolución 0.05°) ===")
    mallorca_grid = generate_ibiza_mallorca_grid()
    print(f"Total puntos Baleares: {len(mallorca_grid)}")
    print("\nPrimeros 10 puntos:")
    for p in mallorca_grid[:10]:
        print(f"  {p['grid_index']:3d}. lat={p['lat']:6.3f}, lon={p['lon']:6.3f} ({p['resolution_m']:4.0f} m, {p['region']})")
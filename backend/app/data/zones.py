"""
Curated coastal reference zones for Spain and Italy (recovered from PaddleGo).

Each zone defines `coast_normal_deg` (seaward normal direction in degrees,
0=N, 90=E, 180=S, 270=W) for Rama A offshore wind ("terral") drift calculations.
"""

from typing import Dict, List, Optional, TypedDict


class CoastalZone(TypedDict):
    id: str
    name: str
    region: str
    country: str
    latitude: float
    longitude: float
    coast_normal_deg: Optional[float]


EMERGENCY_NUMBERS: Dict[str, str] = {
    "ES": "112",
    "IT": "118",
}

SPAIN_ZONES: List[CoastalZone] = [
    {"id": "barcelona", "name": "Barcelona", "region": "Cataluña", "country": "ES", "latitude": 41.39, "longitude": 2.17, "coast_normal_deg": 135.0},
    {"id": "valencia", "name": "Valencia", "region": "Comunidad Valenciana", "country": "ES", "latitude": 39.47, "longitude": -0.38, "coast_normal_deg": 90.0},
    {"id": "alicante", "name": "Alicante", "region": "Comunidad Valenciana", "country": "ES", "latitude": 38.35, "longitude": -0.48, "coast_normal_deg": 120.0},
    {"id": "calpe", "name": "Calp", "region": "Comunidad Valenciana", "country": "ES", "latitude": 38.64, "longitude": 0.05, "coast_normal_deg": 120.0},
    {"id": "cartagena", "name": "Cartagena", "region": "Murcia", "country": "ES", "latitude": 37.60, "longitude": -0.99, "coast_normal_deg": 170.0},
    {"id": "mar-menor", "name": "Mar Menor", "region": "Murcia", "country": "ES", "latitude": 37.75, "longitude": -0.75, "coast_normal_deg": 90.0},
    {"id": "almeria", "name": "Almería", "region": "Andalucía", "country": "ES", "latitude": 36.84, "longitude": -2.46, "coast_normal_deg": 180.0},
    {"id": "granada", "name": "Costa Tropical (Granada)", "region": "Andalucía", "country": "ES", "latitude": 36.74, "longitude": -3.60, "coast_normal_deg": 180.0},
    {"id": "malaga", "name": "Málaga", "region": "Andalucía", "country": "ES", "latitude": 36.72, "longitude": -4.42, "coast_normal_deg": 160.0},
    {"id": "tarifa", "name": "Tarifa", "region": "Andalucía", "country": "ES", "latitude": 36.01, "longitude": -5.61, "coast_normal_deg": 210.0},
    {"id": "conil", "name": "Conil de la Frontera", "region": "Andalucía", "country": "ES", "latitude": 36.27, "longitude": -6.09, "coast_normal_deg": 240.0},
    {"id": "cadiz", "name": "Cádiz", "region": "Andalucía", "country": "ES", "latitude": 36.53, "longitude": -6.29, "coast_normal_deg": 250.0},
    {"id": "huelva", "name": "Huelva", "region": "Andalucía", "country": "ES", "latitude": 37.26, "longitude": -6.94, "coast_normal_deg": 200.0},
    {"id": "palma", "name": "Palma de Mallorca", "region": "Baleares", "country": "ES", "latitude": 39.57, "longitude": 2.65, "coast_normal_deg": 210.0},
    {"id": "ibiza", "name": "Ibiza", "region": "Baleares", "country": "ES", "latitude": 38.91, "longitude": 1.42, "coast_normal_deg": 150.0},
    {"id": "menorca", "name": "Menorca", "region": "Baleares", "country": "ES", "latitude": 39.87, "longitude": 4.32, "coast_normal_deg": 180.0},
    {"id": "gijon", "name": "Gijón", "region": "Asturias", "country": "ES", "latitude": 43.53, "longitude": -5.66, "coast_normal_deg": 0.0},
    {"id": "santander", "name": "Santander", "region": "Cantabria", "country": "ES", "latitude": 43.46, "longitude": -3.80, "coast_normal_deg": 0.0},
    {"id": "bilbao", "name": "Bilbao / Getxo", "region": "País Vasco", "country": "ES", "latitude": 43.35, "longitude": -3.02, "coast_normal_deg": 330.0},
    {"id": "tenerife", "name": "Tenerife", "region": "Canarias", "country": "ES", "latitude": 28.29, "longitude": -16.63, "coast_normal_deg": 150.0},
    {"id": "lanzarote", "name": "Lanzarote", "region": "Canarias", "country": "ES", "latitude": 28.95, "longitude": -13.55, "coast_normal_deg": 135.0},
]

ITALY_ZONES: List[CoastalZone] = [
    {"id": "roma", "name": "Roma (Ostia)", "region": "Lazio", "country": "IT", "latitude": 41.73, "longitude": 12.28, "coast_normal_deg": 230.0},
    {"id": "napoli", "name": "Napoli", "region": "Campania", "country": "IT", "latitude": 40.83, "longitude": 14.25, "coast_normal_deg": 210.0},
    {"id": "amalfi", "name": "Costa Amalfitana", "region": "Campania", "country": "IT", "latitude": 40.63, "longitude": 14.60, "coast_normal_deg": 180.0},
    {"id": "cinque-terre", "name": "Cinque Terre", "region": "Liguria", "country": "IT", "latitude": 44.14, "longitude": 9.64, "coast_normal_deg": 220.0},
    {"id": "toscana", "name": "Toscana", "region": "Toscana", "country": "IT", "latitude": 42.90, "longitude": 10.50, "coast_normal_deg": 250.0},
    {"id": "cagliari", "name": "Cagliari", "region": "Sardegna", "country": "IT", "latitude": 39.22, "longitude": 9.12, "coast_normal_deg": 160.0},
    {"id": "sicilia", "name": "Sicilia (Catania)", "region": "Sicilia", "country": "IT", "latitude": 37.50, "longitude": 15.12, "coast_normal_deg": 100.0},
]


def get_all_zones(country: Optional[str] = None) -> List[CoastalZone]:
    """Return curated coastal zones optionally filtered by country ('ES', 'IT', or 'ALL'/None)."""
    if country is None or country.strip().upper() in ("", "ALL"):
        return [*SPAIN_ZONES, *ITALY_ZONES]
    code = country.strip().upper()
    if code == "ES":
        return list(SPAIN_ZONES)
    if code == "IT":
        return list(ITALY_ZONES)
    return []

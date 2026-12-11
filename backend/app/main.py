from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from typing import List, Optional, Dict, Any

from app.api.open_meteo import fetch_marine_batch, parse_marine_batch_response, test_connection

app = FastAPI(
    title="PaddleRadar API",
    description="Interactive paddle surf safety map - traffic light conditions for coastal zones",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
async def root():
    return {"message": "PaddleRadar API active", "version": "0.1.0"}


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/api/conditions")
async def get_conditions(
    # Bounding box opcional para área específica
    # Formato: ?bbox=lat_min,lon_min,lat_max,lon_max
    bbox: Optional[str] = None,
    # Resolución de grilla en grados (default: 0.05 ≈ 5 km)
    resolution: Optional[float] = None,
    # Horas hacia adelante para previsión (default: 24)
    hours: int = 24,
) -> Dict[str, Any]:
    """
    Obtiene las condiciones semáforo para zonas costeras.
    
    Este endpoint es el puente entre el backend (Open Meteo Marine API) 
    y el frontend (Next.js + MapLibre). Devuelve la grilla costera clasificada 
    con semáforo verde/amarillo/rojo para las próximas horas.
    
    Parámetros:
    - bbox: bounding box opcional en formato "lat_min,lon_min,lat_max,lon_max"
    - resolution: resolución de grilla en grados (default usa la configuración interna)
    - hours: número de horas hacia adelante para previsión (máximo 24)
    """
    try:
        # Generar grilla costera si no se proporciona una bbox específica
        # Si se proporciona bbox, usamos esos límites; si no, usamos España/Mallorca por defecto
        
        # Determinar coordenadas de la grilla
        if bbox:
            try:
                parts = [float(p.strip()) for p in bbox.split(",")]
                if len(parts) != 4:
                    raise ValueError("bbox debe tener 4 valores: lat_min,lon_min,lat_max,lon_max")
                lat_min, lon_min, lat_max, lon_max = parts
                
                # Generar grilla dentro del bbox
                # Resolución default 0.05 si no se especifica
                res = resolution or 0.05
                
                # Generar puntos de grilla dentro del bbox
                lats, lons = [], []
                n_lat = int((lat_max - lat_min) / res) + 1
                n_lon = int((lon_max - lon_min) / res) + 1
                
                for i in range(n_lat):
                    lat = lat_min + i * res
                    for j in range(n_lon):
                        lon = lon_min + j * res
                        lats.append(lat)
                        lons.append(lon)
                        
            except ValueError as e:
                raise HTTPException(status_code=400, detail=str(e))
        else:
            # Grilla por defecto para Mallorca/España
            # Usar una grilla pequeña para la demo, grande para producción
            res = resolution or 0.1
            lats_all = [39.5 + i * res for i in range(5)]
            lons_all = [2.5 + j * res for j in range(5)]
            # Crear todas las combinaciones lat/lon
            coords = [(lat, lon) for lat in lats_all for lon in lons_all]
            lats = [c[0] for c in coords]
            lons = [c[1] for c in coords]
        
        if not lats or not lons:
            raise HTTPException(status_code=400, detail="No se pudieron generar coordenadas de grilla")
        
        # Hacer batch request a Open Meteo Marine API
        marine_data = fetch_marine_batch(
            lats=lats,
            lons=lons,
            forecast_days=min(hours // 24 + 1, 7),  # Open Meteo max 7 días
            cell_selection="sea",
        )
        
        # Parsear y clasificar
        classified = parse_marine_batch_response(marine_data, max_hours=hours)
        
        # Devolver estructura optimizada para el frontend
        return {
            "success": True,
            "grid_info": {
                "resolution_deg": res,
                "total_points": len(classified),
                "coordinates": [
                    {"lat": p["latitude"], "lon": p["longitude"]} for p in classified
                ],
                "hours": hours,
            },
            "conditions": classified,  # Lista ya clasificada por hora
            "metadata": {
                "generated_at": "now",
                "api_source": "open-meteo-marine",
                "forecast_days": min(hours // 24 + 1, 7),
            }
        }
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")
# PaddleRadar

Interactive coastal safety map for paddle surfing (SUP) using a traffic-light (**verde / amarillo / rojo**) system powered by the [Open-Meteo Marine API](https://open-meteo.com/en/docs/marine-weather-api).

## Objectives

PaddleRadar consolidates and replaces an earlier mobile prototype (*PaddleGo*) with a clean, web-first architecture:

- **One-glance safety**: Display real-time and 24h+ hourly sea conditions on an interactive map so paddlers immediately know if the sea is safe.
- **Physics-based 3-branch traffic light (`classify_semaforo`)**:
  - **Rama A — Wind & Offshore Drift**: Evaluates total wind speed (`|v| > 18` km/h yellow, `> 28` km/h red) and offshore drift (`v_off > 5` km/h yellow, `> 15` km/h red) when coastal normal angles are configured.
  - **Rama B — Wave Height**: Significant wave height (`H > 0.6` m yellow, `> 1.2` m red).
  - **Rama C — Wave Steepness (Chop)**: `S = H / (1.56 × T²)` when `H > 0.3` m (`S > 0.04` yellow, `> 0.08` red).
  - **Final status**: Worst level across all three branches.
- **Spain & Italy coastal coverage**: Coastal grid generation for Spain (mainland, Balearics, Canaries) plus curated Spanish and Italian coastal reference zones (`backend/app/data/zones.py`) with local emergency numbers (`112` ES / `118` IT).
- **Zero-cost, privacy-first stack**: No ads, no accounts, no trackers, no Mapbox API key required (uses MapLibre GL JS + OpenStreetMap tiles + Open-Meteo).

## Architecture

- **Backend (`backend/`)**: FastAPI + `httpx` batch client querying Open-Meteo Marine (`cell_selection=sea`, up to 1000 coordinates per request).
- **Frontend (`frontend/`)**: Next.js 14 (App Router) + MapLibre GL JS + Tailwind CSS with an interactive 24-hour forecast slider and click popups.

## Quick Start

### 1. Backend
```bash
cd backend
python3 -m pip install -r requirements.txt
python3 -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` (set `NEXT_PUBLIC_API_URL` if the backend runs on another host).

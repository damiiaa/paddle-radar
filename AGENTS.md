# PaddleRadar - Agent Instructions

## Project Overview
PaddleRadar is an interactive coastal safety map for paddle surfing (SUP) using a traffic light (semáforo) system (**verde / amarillo / rojo**). It queries real marine forecasts from the Open-Meteo Marine API and classifies coastal grid cells across Spain (with planned expansion to Italy).

## Core Objectives (Reconstructed)
1. **At-a-glance safety**: Show immediately whether sea conditions are safe for paddle surfing on an interactive map.
2. **Safety-first 3-branch classification**:
   - **Rama A (Wind & Offshore Drift)**: Total wind speed (`|v|`) + offshore wind component (`v_off`, "el terral empuja mar adentro") once `coast_normal_deg` is defined per coastal zone.
   - **Rama B (Wave Height)**: Significant wave height (`H`).
   - **Rama C (Wave Steepness / Chop)**: `S = H / (1.56 * T²)` when `H > 0.3 m`.
   - Final status = worst level across all three branches.
3. **Full coastal coverage + time slider**: Grid-based coastal coverage (not just a few beaches) with hourly forecast navigation (`T+0h` to `T+24h`+).
4. **Multilingual & regional support**: Spanish (default, emergency `112`) and Italian variant (emergency `118`), using curated zone references in `backend/app/data/zones.py`.
5. **Free & lightweight**: No ads, no accounts, no trackers; uses free Open-Meteo Marine API and MapLibre GL JS (no Mapbox key required).

## Repository Structure
```
paddle-radar/
├── AGENTS.md                       # Agent instructions
├── README.md                       # Project documentation & objectives
├── pyproject.toml                  # Python project metadata & dependencies
├── backend/
│   ├── requirements.txt            # Python dependencies
│   └── app/
│       ├── main.py                 # FastAPI app + CORS + /api/conditions
│       ├── api/open_meteo.py       # Open-Meteo Marine batch client + classify_semaforo()
│       ├── core/grid.py            # Coastal grid generators (Spain & Balearics)
│       └── data/zones.py           # Curated Spain & Italy coastal zones + emergency numbers
└── frontend/
    ├── package.json                # Next.js 14.2.4 + MapLibre GL + Tailwind
    ├── next.config.cjs             # CommonJS config (required by "type": "module")
    ├── tailwind.config.js          # Semantic colors: green/#22c55e, yellow/#f59e0b, red/#ef4444
    ├── tsconfig.json               # TypeScript config
    └── app/
        ├── layout.tsx              # Root layout (loads MapLibre GL 3.2.0)
        ├── page.tsx                # Interactive map + 24h time slider
        └── globals.css             # Tailwind + MapLibre styles
```

## Running Locally / in Remote Devbox

### Backend (FastAPI on port 8000)
```bash
cd backend
python3 -m pip install -r requirements.txt
python3 -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Health check: `curl http://localhost:8000/health` → `{"status":"ok"}`

### Frontend (Next.js on port 3000)
```bash
cd frontend
npm install
npm run dev
```
Set `NEXT_PUBLIC_API_URL` if the backend is hosted on a non-localhost URL (defaults to `http://localhost:8000`).

### Build Frontend
```bash
cd frontend && npm run build
```
Produces `.next/standalone/server.js` for deployment.

## Open-Meteo Marine API
- Endpoint: `GET https://marine-api.open-meteo.com/v1/marine`
- Supports batch queries up to 1000 coordinates per request.
- Always pass `cell_selection=sea` so coastal coordinates snap to sea cells.
- Note: `next.config.cjs` uses `.cjs` because `frontend/package.json` has `"type": "module"`.

## Roadmap / Next Steps
1. Wire `backend/app/core/grid.py` and `backend/app/data/zones.py` into `/api/conditions` instead of the hardcoded 5x5 Mallorca demo grid.
2. Calibrate `coast_normal_deg` per coastal zone/grid cell so Rama A computes real offshore drift (`v_off = |v| * cos(θ)`).
3. Add `/api/zones` endpoint and zone selector / region presets (Spain + Italy) in the frontend.
4. Add `pytest` unit tests for `classify_semaforo()` (Rama A/B/C edge cases) and `/api/conditions`.
5. Improve frontend UX: Tailwind-styled HUD, wind/swell/temperature details in popups, and ES/IT language toggle.
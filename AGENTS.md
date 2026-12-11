# PaddleRadar - Agent Instructions

## Project Overview
PaddleRadar es una aplicación interactiva de mapa que muestra condiciones segeras para pádel surf usando un sistema de semáforo (verde/amarillo/rojo). Consultas condiciones marinas (oleaje, viento, período) y las visualizas por zonas costeras en un mapa interactivo.

**URLs clave:**
- Frontend: http://localhost:3000 (Next.js dev server)
- Backend API: http://localhost:8000 (FastAPI)

## 🏃‍♂️ How to Run Everything

### Levantar ambos servidores
```bash
# Terminal 1 - Backend Python
cd /Users/team/paddleradar/backend && python3 -m uvicorn app.main:app --host 0.0.0.0 --port 8000

# Terminal 2 - Frontend Next.js  
cd /Users/team/paddleradar/frontend && npm run dev
```

### Probar que funcionan
```bash
# Backend health check
curl http://localhost:8000/health
# → {"status":"ok"}

# Frontend initial page
curl http://localhost:3000/
# → PaddleRadar map page
```

### Detener servidores
```bash
# Matar procesos en los puertos 8000 y 3000
kill $(lsof -ti :8000 :3000 2>/dev/null) 2>/dev/null; sleep 1
```

## 🔧 Comandos Críticos (No omitir)

### Instalar dependencias (nunca `npm install` ciegamente)
```bash
# Frontend - desde /paddleradar/frontend
npm install          # Instala package.json + devDeps
npm run dev          # Levanta Next.js en http://localhost:3000

# Backend - desde /paddleradar/backend
python3 -m pip install --break-system-packages -r requirements.txt
# o individual:
python3 -m pip install --break-system-packages fastapi uvicorn httpx pydantic
```

### Problema conocido: next.config.js
- **Siembre usa `.cjs` extension** para Next.js config si el package.json tiene `"type": "module"`
- Error: `module is not defined in ES module scope` → Renombra `next.config.js` → `next.config.cjs`
- El archivo actual usa `module.exports = nextConfig` (CommonJS)

### Tipo Python 3.14
- El entorno usa Python 3.14.0
- Siempre usa `python3 -m pip install --break-system-packages ...` (PEP 668)
- Evita `pip install` sin el flag `--break-system-packages`

## 📁 Estructura del Repositorio

```
/paddleradar/
├── pyproject.toml              # Config Python project / dependencies
├── frontend/
│   ├── package.json            # Next.js 14.2.4 + MapLibre + Tailwind semáforo
│   ├── next.config.cjs         # Next.js config (CommonJS por "type": "module")
│   ├── tailwind.config.js      # Paleta: semantic.green/#22c55e, .yellow/#f59e0b, .red/#ef4444
│   ├── app/
│   │   ├── page.tsx            # Página principal del mapa
│   │   └── layout.tsx          # Layout raíz (Next.js auto-genera)
│   ├── src/                    # (Por crear: componentes, hooks, services)
│   └── node_modules/           # Ya instalado
├── backend/
│   ├── app/
│   │   ├── main.py             # FastAPI + CORS configurado
│   │   ├── api/open_meteo.py   # Cliente Marine API batch (por implementar)
│   │   ├── algorithms/semaforo.py  # Algoritmo clasificación (por implementar)
│   │   ├── core/grid.py       # Generador grilla costera (por implementar)
│   │   └── schemas/            # Modelos Pydantic (por crear)
│   ├── requirements.txt        # (Por generar desde pyproject.toml)
│   └── .venv/                  # Entorno virtual Python (pending)
└── README.md                   # Por documentar
```

## 🔌 Integración MCP / Context7

**Configuración ya realizada por el usuario:**
- MCP server configurado con API key: `ctx7sk-f3ce0700-a234-4591-8b8a-6d53d9ddb970`
- Skill Context7 instalada para documentación en tiempo real
- Para consultar docs de Next.js u otras librerías: usar `skill context7-mcp` o `webfetch` con URLs de Context7

**Cómo acceder al código actualizado:**
- El MCP filesystem apunta a `/Users/team/paddleradar/`
- Yo (el agente) puedo leer/escribir archivos directamente en este directorio
- Siempre tengo las últimas versiones de dependencias al ver `package.json` / `pyproject.toml`

## 🌊 Datos: Open Meteo Marine API

### Endpoint batch (única petición para todas las coordenadas)
```
GET https://marine-api.open-meteo.com/v1/marine
  ?latitude=xx,yy,zz,...      # Hasta 1000 coords por petición
  &longitude=...,...,...      # Must match lats count
  &hourly=wave_height,wave_direction,wave_period,wind_speed_10m,wind_direction_10m,wind_gusts_10m,swell_wave_height,swell_wave_period,sea_surface_temperature
  &cell_selection=sea         # Selecciona celdas sobre mar (crítico)
  &forecast_days=7            # 7 días por defecto, máximo 8
```

### Variables importantes por hora
- `wave_height` - Altura significativa oleaje (m)
- `wave_period` - Período de ola (s) - **crítico para semáforo**
- `wind_speed_10m` - Viento a 10m sobre mar (km/h)
- `wind_direction_10m` - Dirección viento (grados, 0=vengo de N)
- `swell_wave_height` - Altura swell (m)
- `swell_wave_period` - Período swell (s)

### Detección viento costero (offshore/onshore)
- Dirección viento Open Meteo: dónde **viene** el viento (0=N, 90=E, 180=S, 270=W)
- Para saber si es onshore/offshore: comparar dirección viento con normal de costa
- Viento offshore (tierra→mar) = peligroso para pádel (empuja hacia fuera)
- Viento onshore (mar→tierra) = relativamente seguro

## ⚠️ Gotchas y Quirks

### Next.js + TypeScript
- `npm run dev` instala `@types/react` y `@types/node` automáticamente si faltan
- Si hay errores de TS, ejecuta `npx tsc --init` y revisa `tsconfig.json`
- `resolveJsonModule: true` está configurado en tsconfig auto-generado

### Python environment
- Usar siempre `python3 -m pip install --break-system-packages ...`
- No usar `pip install` directo (bloqueado por PEP 668 en macOS)
- El `requirements.txt` se genera desde `pyproject.toml` con `pip-compile`

### Algoritmo semáforo mejorado (implementado)
- Rama A: Viento (Total y Deriva)
  - Con `normal_coast` definido: proyección vectorial `v_off = |v| cos(θ)`
  - Sin `normal_coast` (modo actual): usa módulo `|v|` solo
  - Rojo: `|v| > 28` km/h O `v_off > 15` km/h
  - Amarillo: `|v| > 18` km/h O `v_off > 5` km/h
  - Verde: Todo lo demás
- Rama B: Tamaño de Oleaje Absoluto
  - Rojo: H > 1.2 m
  - Amarillo: H > 0.6 m
  - Verde: H ≤ 0.6 m
- Rama C: Peralte / Chop (inestabilidad lateral)
  - Solo si H > 0.3 m: `S = H / (1.56 × T²)`
  - Rojo: S > 0.08 (olas muy escarpadas, rompientes continuas)
  - Amarillo: S > 0.04 (mar desordenado, trabajo constante de core)
  - Verde: S ≤ 0.04 (swell tendido, condiciones tranquilas)
- **Nivel final** = peor escenario de las tres ramas combinadas
- **TODO**: `normal_coast` angle needs to be defined per coastal zone/grid cell
  - Pendiente de implementar desde `grid.py` o definición por zona
  - Cuando esté disponible, Rama A usará proyección vectorial completa

### ⚠️ Gotchas y Quirks

### Mapa Frontend (Next.js + MapLibre)
- Usar `maplibre-gl` (no necesita API key, a diferencia de Mapbox)
- La paleta semáforo está en `tailwind.config.js` bajo `colors.semantic`
- Cada celda de grilla (0.05° ≈ 5km) se colorea según el semáforo para la hora seleccionada
- Slider temporal muestra condiciones T+1h, T+2h, ..., T+8h

## 🧪 Testing (pending setup)

No hay suite de tests configurada aún. Cuando se agregue:
- Backend: `python3 -m pytest` en `/backend/`
- Frontend: `npm test` o `npx next test`
- Integración: probar endpoint `/api/conditions` con grilla pequeña de prueba

## 📦 Build & Deploy

### Frontend (Next.js standalone)
```bash
cd /Users/team/paddleradar/frontend && npm run build
# Produce .next/standalone/server.js para deploy en Vercel/Cloudflare
```

### Backend (FastAPI)
```bash
cd /Users/team/paddleradar/backend && uvicorn app.main:app --host 0.0.0.0 --port 8000
# O deploy en cualquier plataforma que soporte Python/WSGI
```

## 📬 Próximos Pasos (Roadmap)

1. **Paso 2**: Implementar `fetch_marine_batch()` en `open_meteo.py` ✅ (hecho) y hacer prueba real con Open Meteo
2. **Paso 3**: Clasificar primeras grilla de prueba y mostrar en frontend (ahora con algoritmo mejorado)
3. **Paso 4**: Slider temporal + hover detalles por zona (usando nuevas ramas Rama A/B/C)
4. **Paso 5**: Validar contra datos de PaddleGo / comportamiento esperado
5. **Paso 6**: Despliegue en Vercel (frontend) + elegir backend hosting
6. **Paso 7**: Definir `normal_coast` por zona costera e integrar cálculo de deriva offshore en Rama A

### Mapa Frontend (Next.js + MapLibre)
- Usar `maplibre-gl` (no necesita API key, a diferencia de Mapbox)
- La paleta semáforo está en `tailwind.config.js` bajo `colors.semantic`
- Cada celda de grilla (0.05° ≈ 5km) se colorea según el semáforo para la hora seleccionada
- Slider temporal muestra condiciones T+1h, T+2h, ..., T+8h

## 🧪 Testing (pending setup)

No hay suite de tests configurada aún. Cuando se agregue:
- Backend: `python3 -m pytest` en `/backend/`
- Frontend: `npm test` o `npx next test`
- Integración: probar endpoint `/api/conditions` con grilla pequeña de prueba

## 📦 Build & Deploy

### Frontend (Next.js standalone)
```bash
cd /Users/team/paddleradar/frontend && npm run build
# Produce .next/standalone/server.js para deploy en Vercel/Cloudflare
```

### Backend (FastAPI)
```bash
cd /Users/team/paddleradar/backend && uvicorn app.main:app --host 0.0.0.0 --port 8000
# O deploy en cualquier plataforma que soporte Python/WSGI
```

## 📬 Próximos Pasos (Roadmap)

1. **Paso 2**: Implementar `fetch_marine_batch()` en `open_meteo.py` y hacer prueba real con Open Meteo
2. **Paso 3**: Clasificar primeras grilla de prueba y mostrar en frontend
3. **Paso 4**: Slider temporal + hover detalles por zona
4. **Paso 5**: Validar contra datos de PaddleGo / comportamiento esperado
5. **Paso 6**: Despliegue en Vercel (frontend) + elegir backend hosting
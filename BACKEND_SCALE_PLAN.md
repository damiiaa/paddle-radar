# Plan de Escalado, Caché y Monetización del Backend — PaddleRadar

## Estado Actual (Prototipo Serverless)
- **Frontend**: Next.js estático (`frontend/out/`) desplegado en **Cloudflare Pages** (gratis, CDN global, sin cold starts).
- **Datos**: El navegador carga `/data/dense_grid_points.json` y `/data/coastal_sea_zones.geojson` desde Cloudflare CDN y consulta directamente a Open-Meteo Marine + Forecast (`forecast_days=2`).
- **Cuándo es suficiente**: Hasta varios miles de visitantes diarios, uso no comercial, sin cuentas de usuario ni alertas.

---

## Fase 1 — Si la web se vuelve viral (Caché compartida en Edge, coste ~0–5 €/mes)
**Problema que resuelve**: Evitar que cada visitante dispare 2 peticiones a Open-Meteo desde su IP y evitar alcanzar límites de rate-limit (600 req/min o 10.000/día).

**Solución recomendada**: **Cloudflare Worker + Cloudflare Cache API / KV** delante de Open-Meteo:
1. Crear un Worker en `/api/conditions` que:
   - Consulte Open-Meteo **una sola vez cada 10–15 minutos** (o bajo demanda con `Cache-Control: s-maxage=900`).
   - Sirva el JSON pre-clasificado desde el edge cache de Cloudflare a **millones de usuarios** sin tocar Open-Meteo más de 96 veces al día.
2. En el frontend (`frontend/app/page.tsx`), basta con definir `NEXT_PUBLIC_API_URL=https://api.paddleradar.com` (sin cambiar una línea de código del mapa).

---

## Fase 2 — Backend completo (`backend/`) para funciones avanzadas
**Cuándo activarlo**: Si añadimos alertas por email/Telegram/push, favoritos de playas, históricos, o modelos meteorológicos propios.

**Arquitectura**:
- Desplegar `backend/` (FastAPI) en **Fly.io**, **Railway** o **Render** (instancia siempre activa sin sleep).
- Sustituir el caché en memoria (`_conditions_cache` en `backend/app/main.py`) por **Redis / Upstash** con un cron job cada 15 minutos que refresque las 354+ zonas en segundo plano.
- Añadir PostgreSQL/Supabase si se habilitan cuentas de usuario y alertas personalizadas.

---

## Fase 3 — Monetización y uso comercial
**Requisitos legales y técnicos**:
1. **Licencia de datos marinos**: La API gratuita de Open-Meteo es **solo para uso no comercial**. Para monetizar (suscripciones Pro, escuelas de SUP, clubes, publicidad ética o API B2B), contratar:
   - **Open-Meteo Commercial Plan**, o
   - **Copernicus Marine Service (CMEMS)** (gratuito incluso para uso comercial en Europa, ideal para España e Italia) + modelos locales de viento (AEMET OpenData en España / Meteored / ECMWF).
2. **Ideas de monetización sin estropear la UX gratuita**:
   - **Plan Gratuito**: Mapa semáforo 48h de toda la costa y lagos (sin anuncios intrusivos).
   - **PaddleRadar Pro (2–4 €/mes)**: Previsión a 7 días, alertas automáticas (*"Avísame cuando Barcelona esté en Verde mañana a las 08:00"*), rutas recomendadas según viento/corriente y widget embebible para escuelas/tiendas de SUP.
   - **B2B / Escuelas y Alquileres de SUP**: Panel en tiempo real y semáforo embebido en la web de cada escuela/club.

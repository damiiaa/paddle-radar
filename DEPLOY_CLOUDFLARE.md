# Despliegue en Cloudflare Pages — PaddleRadar

El frontend de Next.js está configurado con `output: 'export'` en `frontend/next.config.cjs` y `frontend/wrangler.toml`, generando una versión estática lista para publicar en **Cloudflare Pages** (`frontend/out/`).

## Opción 1: Despliegue automático desde GitHub (Recomendado)
1. Entra en [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Selecciona el repositorio `damiiaa/paddle-radar`.
3. Configura el build:
   - **Root directory**: `frontend`
   - **Build command**: `npm run build`
   - **Build output directory**: `out`
4. En **Environment variables**, añade:
   - `NEXT_PUBLIC_API_URL` = URL pública de tu backend FastAPI (por ejemplo `https://paddleradar-api.onrender.com` o `https://api.tudominio.com`).

## Opción 2: Despliegue directo por CLI con Wrangler
```bash
cd frontend
npm install
NEXT_PUBLIC_API_URL=https://tu-backend-api.com npm run build
npx wrangler pages deploy out --project-name paddleradar
```

## Backend FastAPI (`backend/`)
El backend Python (`backend/app/main.py`) puede desplegarse en cualquier servicio gratuito/ligero (Render, Railway, Fly.io o Docker):
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Tiene CORS habilitado para aceptar peticiones desde tu dominio `*.pages.dev`.

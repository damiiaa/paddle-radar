import "./globals.css"
import Script from "next/script"

export const metadata = {
  title: '🏄‍♂️ PaddleRadar - Mapa de Seguridad Costera',
  description: 'Semáforo marino para pádel surf',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="es">
      <head>
        <Script src="https://unpkg.com/maplibre-gl@3.2.0/dist/maplibre-gl.js" strategy="beforeInteractive" />
        <link rel="stylesheet" href="https://unpkg.com/maplibre-gl@3.2.0/dist/maplibre-gl.css" />
      </head>
      <body>{children}</body>
    </html>
  )
}
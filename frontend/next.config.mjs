/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  typescript: {
    ignoreBuildErrors: true,
  },
  env: {
    OPEN_METEO_BASE: 'https://marine-api.open-meteo.com/v1/marine',
  },
  output: 'export',
  images: {
    unoptimized: true,
  },
  webpack: (config) => {
    config.resolve.fallback = { ...config.resolve.fallback, fs: false, tls: false, net: false };
    return config;
  },
};

export default nextConfig;

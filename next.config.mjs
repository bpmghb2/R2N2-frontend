/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Gera build autossuficiente (.next/standalone) para imagem Docker enxuta.
  output: 'standalone',
  // NÃO declarar BACKEND_URL em `env`: isso o inlinaria no build (fixando o valor
  // de dev). Os route handlers do BFF leem `process.env.BACKEND_URL` em runtime,
  // então o valor vem do ambiente do container (ex.: http://backend:3002 no compose).
};

export default nextConfig;

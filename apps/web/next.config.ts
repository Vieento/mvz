import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Los paquetes del monorepo se publican como TypeScript sin compilar.
  transpilePackages: ["@mvz/core", "@mvz/db", "@mvz/ui-tokens"],
  // Todas las pantallas se renderizan en el navegador tras iniciar sesión, así que la validación
  // automática de "navegación instantánea" no aplica; solo se valida donde se pida explícitamente.
  devIndicators: { position: "bottom-right" },
  experimental: { instantInsights: { validationLevel: "manual-warning" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

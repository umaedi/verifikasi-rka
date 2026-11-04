import type { NextConfig } from "next";

// .env dibaca dari web/.env, yaitu symlink ke ../.env (satu berkas untuk web, worker, tools).

const nextConfig: NextConfig = {
  output: "standalone", // image Docker ringan (docker-compose.yml)
  // Aplikasi internal di balik login: semua halaman membaca sesi per request,
  // sehingga dipakai model rendering dinamis biasa (tanpa Cache Components).
  cacheComponents: false,
  partialPrefetching: false,
  serverExternalPackages: ["exceljs"],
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

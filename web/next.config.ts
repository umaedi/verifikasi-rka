import type { NextConfig } from "next";

// .env dibaca dari web/.env, yaitu symlink ke ../.env (satu berkas untuk web, worker, tools).

const nextConfig: NextConfig = {
  output: "standalone", // image Docker ringan (docker-compose.yml)
  // indikator mode dev dipindah ke kanan bawah agar tidak menutupi panel pengguna di sidebar
  devIndicators: { position: "bottom-right" },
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

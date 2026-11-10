import "server-only";

/** Ambil variabel .env wajib; gagal dengan pesan yang menyebut cara memperbaikinya. */
export function requireEnv(name: string, hint: string): string {
  const val = process.env[name];
  if (!val) {
    throw new Error(`${name} belum diisi di .env (root repo verifikasi-rka). ${hint}`);
  }
  return val;
}

let peringatanDevLogin = false;

export function devLoginEnabled(): boolean {
  if (process.env.AUTH_DEV_LOGIN !== "true") return false;
  // Server uji coba/demo: hanya bila diizinkan eksplisit DAN situs dilindungi kata sandi di
  // reverse proxy (Access List Nginx Proxy Manager). Siapa pun yang bisa membuka /login dapat
  // masuk sebagai peran apa pun, termasuk admin. Tanpa izin, dev login dimatikan (bukan error,
  // agar login NIP + kata sandi tetap berjalan).
  if (process.env.NODE_ENV === "production" && process.env.AUTH_DEV_LOGIN_PRODUCTION !== "true") {
    if (!peringatanDevLogin) {
      peringatanDevLogin = true;
      console.warn("[auth] AUTH_DEV_LOGIN=true diabaikan di production (AUTH_DEV_LOGIN_PRODUCTION bukan true); login dev nonaktif.");
    }
    return false;
  }
  return true;
}

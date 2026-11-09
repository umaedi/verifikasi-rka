import "server-only";

/** Ambil variabel .env wajib; gagal dengan pesan yang menyebut cara memperbaikinya. */
export function requireEnv(name: string, hint: string): string {
  const val = process.env[name];
  if (!val) {
    throw new Error(`${name} belum diisi di .env (root repo verifikasi-rka). ${hint}`);
  }
  return val;
}

export function devLoginEnabled(): boolean {
  if (process.env.AUTH_DEV_LOGIN !== "true") return false;
  // Server uji coba/demo: hanya bila diizinkan eksplisit DAN situs dilindungi kata sandi di
  // reverse proxy (Access List Nginx Proxy Manager). Siapa pun yang bisa membuka /login dapat
  // masuk sebagai peran apa pun, termasuk admin.
  if (process.env.NODE_ENV === "production" && process.env.AUTH_DEV_LOGIN_PRODUCTION !== "true") {
    throw new Error(
      "AUTH_DEV_LOGIN=true tidak boleh dipakai di production. Hapus AUTH_DEV_LOGIN dari .env server dan gunakan SSO SIAPTUBA " +
        "(atau, khusus server uji coba yang dilindungi kata sandi di proxy, set AUTH_DEV_LOGIN_PRODUCTION=true).",
    );
  }
  return true;
}

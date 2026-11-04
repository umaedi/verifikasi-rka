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
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "AUTH_DEV_LOGIN=true tidak boleh dipakai di production. Hapus AUTH_DEV_LOGIN dari .env server dan gunakan SSO SIAPTUBA.",
    );
  }
  return true;
}

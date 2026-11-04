import "server-only";
import { requireEnv } from "./env";

/** Konfigurasi SSO SIAPTUBA (OAuth2 Passport, lihat siaptuba docs/SSO_CLIENT_INTEGRATION.md). */
export function ssoConfig() {
  const appUrl = requireEnv("APP_URL", "Isi dengan URL publik aplikasi ini, mis. https://verifikasi-rka.tulangbawangkab.go.id");
  const base = requireEnv("SIAPTUBA_BASE_URL", "Isi dengan URL SIAPTUBA, mis. https://siaptuba.tulangbawangkab.go.id");
  return {
    appUrl,
    authorizeUrl: `${base}/oauth/authorize`,
    tokenUrl: `${base}/oauth/token`,
    userUrl: `${base}/api/sso/user`,
    clientId: requireEnv("SIAPTUBA_CLIENT_ID", "Minta Client ID ke admin SIAPTUBA (/admin/oauth-client)."),
    clientSecret: requireEnv("SIAPTUBA_CLIENT_SECRET", "Minta Client Secret ke admin SIAPTUBA (/admin/oauth-client)."),
    redirectUri: `${appUrl}/auth/siaptuba/callback`,
  };
}

/** ID pengguna SIAPTUBA yang otomatis menjadi admin aplikasi ini. */
export function adminIds(): string[] {
  return (process.env.ADMIN_SIAPTUBA_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export type SiaptubaUser = {
  id: string;
  nama: string;
  email: string | null;
  photo: string | null;
  opd_id: string | number | null;
  opd_nama: string | null;
};

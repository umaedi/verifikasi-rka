import type { NextRequest } from "next/server";

/**
 * URL absolut untuk redirect. Di build standalone, req.url berhost alamat bind server
 * (http://0.0.0.0:3000), bukan domain publik di balik reverse proxy, sehingga redirect
 * dari req.url membawa browser ke 0.0.0.0. APP_URL diutamakan (tidak dapat dibelokkan lewat
 * header Host palsu); tanpa APP_URL dipakai header X-Forwarded-* / Host.
 */
export function urlApp(path: string, req: NextRequest) {
  const app = process.env.APP_URL?.trim().replace(/\/$/, "");
  if (app) return new URL(path, `${app}/`);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0].trim() || "http";
  return host ? new URL(path, `${proto}://${host}`) : new URL(path, req.url);
}

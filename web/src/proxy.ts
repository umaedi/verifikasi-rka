import { NextResponse, type NextRequest } from "next/server";
import { urlApp } from "@/lib/urlApp";

// Cek optimistis untuk halaman: tanpa cookie sesi langsung ke /login. Validasi sesi &
// peran tetap di server (lib/auth.ts); route /api menjawab 401 JSON sendiri (lib/api.ts).
export function proxy(req: NextRequest) {
  if (!req.cookies.has("vrka_session")) {
    const tujuan = urlApp("/login", req);
    // QR tanda tangan (D56): setelah login kembali ke halaman verifikasi /v/<id>.
    if (req.nextUrl.pathname.startsWith("/v/")) tujuan.searchParams.set("lanjut", req.nextUrl.pathname);
    return NextResponse.redirect(tujuan);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!login|auth|api|_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|ico)$).*)"],
};

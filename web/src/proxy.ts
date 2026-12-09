import { NextResponse, type NextRequest } from "next/server";
import { urlApp } from "@/lib/urlApp";

// Cek optimistis untuk halaman: tanpa cookie sesi langsung ke /login. Validasi sesi &
// peran tetap di server (lib/auth.ts); route /api menjawab 401 JSON sendiri (lib/api.ts).
export function proxy(req: NextRequest) {
  if (!req.cookies.has("vrka_session")) {
    return NextResponse.redirect(urlApp("/login", req));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!login|auth|api|_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|ico)$).*)"],
};

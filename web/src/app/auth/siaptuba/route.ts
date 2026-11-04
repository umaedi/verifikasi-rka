import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ssoConfig } from "@/lib/siaptuba";

export async function GET() {
  const cfg = ssoConfig();
  const state = randomBytes(16).toString("hex");
  (await cookies()).set("vrka_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/auth/siaptuba",
    maxAge: 600,
  });
  const url = new URL(cfg.authorizeUrl);
  url.search = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: "code",
    scope: "",
    state,
  }).toString();
  return NextResponse.redirect(url);
}

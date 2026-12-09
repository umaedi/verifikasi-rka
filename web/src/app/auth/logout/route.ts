import { NextResponse, type NextRequest } from "next/server";
import { urlApp } from "@/lib/urlApp";
import { destroySession } from "@/lib/session";

export async function POST(req: NextRequest) {
  await destroySession();
  return NextResponse.redirect(urlApp("/login", req), 303);
}

import { NextResponse, type NextRequest } from "next/server";
import { handleEmailLink } from "@/lib/auth/email-link";
import { passwordRecoveryEnabled } from "@/lib/auth/features";

// Enlace de "recuperar contraseña" → pantalla para escribir la nueva.
export async function GET(request: NextRequest) {
  if (!passwordRecoveryEnabled()) return NextResponse.redirect(new URL("/login", request.url));
  return handleEmailLink(request, "/nueva-contrasena");
}

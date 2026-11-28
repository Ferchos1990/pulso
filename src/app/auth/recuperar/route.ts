import type { NextRequest } from "next/server";
import { handleEmailLink } from "@/lib/auth/email-link";

// Enlace de "recuperar contraseña" → pantalla para escribir la nueva.
export async function GET(request: NextRequest) {
  return handleEmailLink(request, "/nueva-contrasena");
}

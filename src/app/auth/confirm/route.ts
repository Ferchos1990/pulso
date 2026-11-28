import type { NextRequest } from "next/server";
import { handleEmailLink } from "@/lib/auth/email-link";

// Enlaces de confirmación de email y enlace mágico → /hoy.
export async function GET(request: NextRequest) {
  return handleEmailLink(request, "/hoy");
}

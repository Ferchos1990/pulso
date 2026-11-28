import { permanentRedirect } from "next/navigation";

// Dirección antigua del contrato de encargo: ahora vive en /legal/profesionales.
export default function ContratoEncargoRedirect() {
  permanentRedirect("/legal/profesionales");
}

import type { MetadataRoute } from "next";

// Se sirve en /manifest.webmanifest. El service worker (Serwist) llega en H10.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pulso",
    short_name: "Pulso",
    description: "Entrenamiento y nutrición, con o sin tu profesional.",
    lang: "es",
    start_url: "/hoy",
    scope: "/",
    display: "standalone",
    background_color: "#EDEFE9",
    theme_color: "#17212B",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

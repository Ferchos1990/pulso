import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import { ServiceWorkerRegistration } from "@/components/service-worker";
import { SPLASH_SCREENS } from "@/lib/pwa/splash-screens.mjs";
import "./globals.css";

// next/font descarga las fuentes al compilar y las sirve desde nuestro dominio:
// el navegador del usuario no contacta con Google.
const barlow = Barlow({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const barlowCondensed = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: { default: "Pulso", template: "%s · Pulso" },
  description: "Entrenamiento y nutrición, con o sin tu profesional.",
  appleWebApp: {
    capable: true,
    title: "Pulso",
    statusBarStyle: "default",
    // Pantallas de arranque del iPhone (generadas con scripts/generate-pwa-assets.mjs).
    startupImage: SPLASH_SCREENS.map((s) => ({
      url: `/splash/${s.file}`,
      media: `(device-width: ${s.width}px) and (device-height: ${s.height}px) and (-webkit-device-pixel-ratio: ${s.ratio}) and (orientation: portrait)`,
    })),
  },
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#EDEFE9" },
    { media: "(prefers-color-scheme: dark)", color: "#0E1318" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${barlow.variable} ${barlowCondensed.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        {children}
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}

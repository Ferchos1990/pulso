// Copia el «worker» de MapLibre a public/ para que el navegador pueda cargarlo
// (el empaquetador de Next no lo incluye). Se ejecuta antes de `dev` y `build`.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public/maplibre", { recursive: true });
copyFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "public/maplibre/maplibre-gl-worker.mjs");

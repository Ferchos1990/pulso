// Pantallas de arranque de iPhone (vertical). La usan scripts/generate-pwa-assets.mjs
// para generar los PNG y src/app/layout.tsx para enlazarlos con su media query.
// width/height en puntos CSS, ratio = devicePixelRatio.
export const SPLASH_SCREENS = [
  { width: 440, height: 956, ratio: 3, file: "splash-1320x2868.png" }, // 16/17 Pro Max
  { width: 420, height: 912, ratio: 3, file: "splash-1260x2736.png" }, // Air
  { width: 402, height: 874, ratio: 3, file: "splash-1206x2622.png" }, // 16/17 Pro, 17
  { width: 430, height: 932, ratio: 3, file: "splash-1290x2796.png" }, // 14 Pro Max, 15 Plus/Pro Max, 16 Plus
  { width: 393, height: 852, ratio: 3, file: "splash-1179x2556.png" }, // 14 Pro, 15, 15 Pro, 16, 16e
  { width: 428, height: 926, ratio: 3, file: "splash-1284x2778.png" }, // 12/13 Pro Max, 14 Plus
  { width: 390, height: 844, ratio: 3, file: "splash-1170x2532.png" }, // 12, 13, 14
  { width: 375, height: 812, ratio: 3, file: "splash-1125x2436.png" }, // X, XS, 11 Pro, 12/13 mini
  { width: 414, height: 896, ratio: 3, file: "splash-1242x2688.png" }, // XS Max, 11 Pro Max
  { width: 414, height: 896, ratio: 2, file: "splash-828x1792.png" }, // XR, 11
  { width: 414, height: 736, ratio: 3, file: "splash-1242x2208.png" }, // 6/7/8 Plus
  { width: 375, height: 667, ratio: 2, file: "splash-750x1334.png" }, // SE 2.ª y 3.ª gen., 6/7/8
  { width: 320, height: 568, ratio: 2, file: "splash-640x1136.png" }, // SE 1.ª gen.
];

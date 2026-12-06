# 02 · Arquitectura

> Actualizado el 29-11-2026. Lo que ya no aplica está marcado. Pendientes en [`ROADMAP.md`](ROADMAP.md).

## Visión general

```
iPhone / navegador (PWA)
        │  HTTPS
        ▼
Vercel (Next.js, región dub1) ── server actions / route handlers
        │  @supabase/ssr con la sesión del usuario (anon key + JWT)
        ▼
Supabase (Irlanda eu-west-1, UE)
  ├─ Auth (email + contraseña, MFA TOTP)
  ├─ Postgres con RLS  ← aquí se deciden los permisos
  └─ Storage (sin usar; fotos de progreso, fase 2)

Desde el navegador, además: teselas del mapa (OpenFreeMap). El Excel se genera en el propio
dispositivo (SheetJS) y no pasa por ningún servidor.
```

La app **nunca** usa la clave de servicio para peticiones de usuarios: todas las consultas viajan con el JWT del usuario y Postgres aplica las políticas RLS. Así, aunque haya un fallo en la interfaz, un profesional no puede leer datos que el cliente no le ha compartido.

## Velocidad

La app debe sentirse instantánea como Pulso v1. Piezas (medición en `e2e/velocidad.spec.ts`, `PERF=1`):

- **Región:** funciones de Vercel en `dub1` (Dublín, `vercel.json`), junto a Supabase eu-west-1.
- **Pantallas en caché privada:** cada pestaña (Hoy, Entrenar, Actividad, Comida, Cuerpo, Metas) y la sesión de entreno renderizan su contenido en un componente `"use cache: private"` (`src/lib/cache.ts`, 5 min). Ese resultado vive **solo en la memoria del navegador del propio usuario** (no se guarda en el servidor ni se comparte) y se borra al recargar. Permite que la barra de pestañas (`prefetch`) las **precargue** y que volver a una pestaña sea inmediato. Dentro de esas funciones se usa `createSessionClient()`/`requireSessionUser()` (sin `connection()`).
- **Invalidación:** toda server action del cliente que guarda datos llama a `revalidatePath("/", "layout")`, que vacía esa caché del navegador: lo que cambia el usuario se ve al momento en todas las pestañas. Lo que cambie otra persona (p. ej. el profesional asigna una rutina) aparece como mucho en 5 min o al recargar.
- **Catálogo base:** alimentos y ejercicios base (sin datos personales) se leen con la clave pública (migración 0009) y se cachean un día en el servidor para todos (`src/lib/catalog.ts`). Los propios de cada usuario se piden con su sesión.
- **Actualizaciones optimistas:** en Comida (`DayProvider`, `useOptimistic`) añadir, editar, quitar y marcar se ve al instante (también los totales) y se guarda detrás; si falla, se deshace y se muestra el error.
- **Entreno en el teléfono:** la sesión vive en un borrador local y no espera al servidor para empezar ni para añadir ejercicios; la referencia «Anterior» llega en segundo plano (`pendingLast`, `applyLastSets`). Solo «Terminar» guarda en el servidor.
- **Esqueletos de carga** (`src/components/skeleton.tsx`) en lugar de «Cargando…».

## Entornos

**Situación actual (piloto interno):**

| Entorno | Supabase | Vercel | Para qué |
|---|---|---|---|
| Local | `pulso-dev` | `npm run dev` | Desarrollar con Claude Code |
| Preview | `pulso-dev` | Despliegue de cada rama / pull request | Probar en el móvil antes de fusionar |
| Producción (URL de Vercel) | `pulso-dev` | Rama `main` | Fernando y cuentas de prueba |

Solo existe un proyecto de Supabase: `pulso-dev` (ref `kwcddvmgkjobkehcizug`, Irlanda eu-west-1). La CLI lo etiqueta "Pulso · production", pero es el de desarrollo. Desde el 29-11-2026 tiene **usuarios de prueba reales** (conocidos de Fernando): se trata como producción. Nunca `supabase db reset`, nunca borrar usuarios ni datos que no haya creado la propia tarea, y los tests usan solo emails que empiezan por `test+` y los borran al terminar (ver `CLAUDE.md`).

**Objetivo (entrega 8B, pendiente):**

| Entorno | Supabase | Vercel |
|---|---|---|
| Local y Preview | `pulso-dev` | ramas |
| Producción | `pulso-prod` (plan Pro, eu-west-1) | `main`, dominio propio |

Usamos proyectos de Supabase en la nube (no Docker local) porque es más sencillo. Los datos de `pulso-dev` deben ser ficticios (salvo, durante el piloto interno, los de Fernando).

## Repositorio

- GitHub privado `Ferchos1990/pulso`. `main` solo se cambia mediante pull request, que Claude Code crea y fusiona cuando lint, typecheck, tests y build están en verde; después borra la rama.
- Vercel conectado al repositorio: cada push a una rama crea una URL de preview; cada merge a `main` publica en producción.
- Migraciones de base de datos en `supabase/migrations/` (0001–0014, todas aplicadas en pulso-dev), con la CLI (`npx supabase db push --remote`), primero en dev y, cuando exista, en prod.

## Autenticación

- Registro e inicio de sesión con email + contraseña (mínimo 10 caracteres) y casilla de mayor de 18 años.
- **Ahora (piloto):** confirmación de email **desactivada** en Supabase: al registrarte entras directamente en `/hoy`. Sin enlace mágico ni "recuperar contraseña" en la interfaz.
- **Pendiente para el lanzamiento (entrega 8B):** SMTP propio, confirmación de email obligatoria y "recuperar contraseña" visible. El código está listo y **desactivado** con variables de entorno de servidor (`src/lib/auth/features.ts`): `AUTH_PASSWORD_RECOVERY=on` muestra "¿Has olvidado tu contraseña?" y habilita `/recuperar`, `/nueva-contrasena` y `/auth/recuperar` (si está apagado dan 404 o vuelven a `/login`); `AUTH_EMAIL_CONFIRMATION=on` ofrece reenviar el enlace en `/verifica-tu-email` y lleva allí a quien intenta entrar sin haber confirmado (además hay que activar *Confirm email* en Supabase). El enlace mágico, opcional.
- Registro: casillas de mayor de 18 años y de aceptación de condiciones y privacidad, desmarcadas; ambas se guardan con fecha en `profiles` (la de condiciones, con su versión).
- **MFA (TOTP) obligatoria para profesionales** antes de ver datos de clientes (nivel de garantía `aal2`). Recomendada para clientes.
- ~~Bloqueo local con PIN de 4 dígitos~~ (no implementado; opcional, sin prioridad).
- La MFA se da de alta y se verifica **en el servidor** (server actions, desde las correcciones): nombre de factor único, borra altas a medias y reintenta una vez.
- Al registrarse, un trigger crea la fila en `profiles`. Hacerse profesional crea `professional_profiles` tras aceptar el contrato de encargo.

## Rutas

| Ruta | Acceso |
|---|---|
| `/login`, `/registro`, `/verifica-tu-email`, `/legal/*`, `/offline` | Pública |
| `/recuperar`, `/nueva-contrasena`, `/auth/recuperar` | Solo con `AUTH_PASSWORD_RECOVERY=on` (si no, 404 o `/login`) |
| `/hoy`, `/entrenar` (+ `rutina/…`, `sesion`, `historial/…`, `informes`), `/actividad` (+ `grabar`, `[id]`, `informes`), `/comida` (+ `informes`), `/cuerpo` (+ `informes`), `/ajustes` (+ `profesional`, `profesionales/[linkId]`, `accesos`, `consentimiento`) | Usuario autenticado |
| `/pro/seguridad`, `/pro/verificar` | Profesional (alta y verificación de MFA) |
| `/pro`, `/pro/clientes/[id]/…`, `/pro/plantillas/…`, `/pro/invitar`, `/pro/archivo` | Profesional con MFA verificada (`aal2`) |
| `/informes` | Redirige a `/hoy` (pestaña eliminada en la tanda 4; `next.config.ts`) |
| `POST /api/cuenta/borrar` | Usuario autenticado; único sitio con la clave secreta |

El `src/proxy.ts` refresca la sesión de Supabase y redirige según estas reglas (en Next.js 16 el antiguo `middleware.ts` se llama `proxy.ts`; hace lo mismo y se ejecuta en Node.js). `requireProSession` (`src/lib/auth/pro.ts`) decide a dónde mandar al profesional sin alta o sin MFA. Las comprobaciones reales de permisos están en la base de datos.

## Excel e informes (tanda 3)

- Los informes de cada sección (`/entrenar/informes`, `/comida/informes`, `/cuerpo/informes`, `/actividad/informes`) se calculan en el servidor con funciones puras de `src/lib/logic` (`reports.ts`, `section-reports.ts`, `consolidated.ts`, `body-table.ts`) a partir de consultas acotadas por fecha.
- «Descargar en Excel» (`src/components/excel-button.tsx`) genera el `.xlsx` **en el dispositivo** con SheetJS. En móvil abre la hoja de compartir (`navigator.share`); en ordenador, descarga. El paquete `xlsx` se instala desde el CDN oficial de SheetJS (versión fijada 0.20.3) porque la versión de npm está abandonada.

## Resumen semanal (tanda 4)

- `src/lib/weekly-report.ts` lee las 8 semanas completas anteriores solo de los bloques indicados (`WeeklyShares`) y `src/lib/logic/weekly-summary.ts` las convierte en frases. `src/components/weekly-summary-card.tsx` lo pinta en Hoy (cliente) y en `/pro/clientes/[id]/resumen` (profesional, tras `log_access` de cada bloque compartido).

## Escáner de códigos de barras (tanda 4)

- `@zxing/browser` + `@zxing/library` (versiones fijadas), cargados solo al abrir el escáner. La imagen de la cámara se procesa en el teléfono. `Permissions-Policy: camera=(self)`.
- La búsqueda la hace la server action `lookupBarcode`: primero `foods.barcode` del usuario y después `world.openfoodfacts.org/api/v2/product/{código}` desde el servidor (solo se envía el código; sin datos de la cuenta ni IP del usuario). Por eso la CSP no cambia.

## PWA

- `manifest.webmanifest` (`src/app/manifest.ts`) con nombre, iconos (192/512, `maskable` y `apple-touch-icon`), `display: standalone`, colores. Pantallas de arranque del iPhone en `public/splash/` enlazadas desde `src/app/layout.tsx`. Iconos y pantallas se regeneran con `node scripts/generate-pwa-assets.mjs` (lista de tamaños en `src/lib/pwa/splash-screens.mjs`).
- Service worker con Serwist (`src/sw/sw.ts`), compilado con esbuild a `public/sw.js` antes de `dev` y `build` (`scripts/build-sw.mjs`; no se sube al repositorio). Se registra solo en producción. Caché de recursos estáticos (cache-first) y página `/offline` precargada. Los datos se leen siempre de Supabase, con **una excepción (tanda 4, entreno sin cobertura)**: `OfflineWorkoutCache` (`src/components/offline-cache.tsx`) guarda `/entrenar` y `/entrenar/sesion` con sus JS/CSS en la caché `pulso-entreno` al abrir la app (cada 10 min como mucho) y el service worker solo la sirve si la red falla o tarda más de 8 s. Se borra al llegar a las pantallas de acceso (sesión cerrada). Los entrenos terminados sin red esperan en `localStorage` y los sube `PendingSync` (`src/components/pending-sync.tsx`) al volver la conexión. (Se descartó `@serwist/turbopack` porque su ruta usa `dynamic = "force-static"`, incompatible con `cacheComponents`.)
- *Ajustes › Instalar en tu iPhone* explica "Añadir a pantalla de inicio" (y detecta si ya está instalada).
- **Notificaciones web push (tanda 6, solo metas):** claves VAPID en `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (pública) y `VAPID_PRIVATE_KEY` (solo servidor); `VAPID_SUBJECT` opcional. El interruptor de la pestaña *Metas* (apartado «Avisos») pide permiso, suscribe el dispositivo (`pushManager.subscribe`) y guarda la suscripción con `save_push_subscription`. El servidor envía con `web-push` (`src/lib/push.ts`) al guardar el registro que completa una meta; el service worker muestra la notificación (`push`) y abre `/metas` al tocarla (`notificationclick`). El texto es genérico, sin valores de salud. En iPhone solo funciona con la PWA añadida a la pantalla de inicio (iOS 16.4 o posterior). Las suscripciones caducadas (404/410) se borran solas.
- **Celebración de metas:** `GoalCelebration` (en el layout del cliente) consulta `GET /api/metas/celebraciones` al abrir la app, al cambiar de pantalla y al volver a ella. Es un route handler (no una server action) para no retrasar la navegación.
- GPS: opción principal de Actividad (`/actividad/grabar`, `Recorder`). `navigator.geolocation.watchPosition` con la app en primer plano y Wake Lock durante toda la grabación (también en pausa). Antes de empezar, una hoja avisa de que bloquear el iPhone pausa el GPS. **Huecos por bloqueo:** la página guarda una «señal de vida» (cada segundo en memoria y cada 5 s en el borrador de `localStorage`); al volver a estar visible, o al recargar la página, si han pasado más de 20 s (`GPS_GAP_MS`) se marca un tramo nuevo (`markGap`), se avisa y no se suma la distancia del hueco. Las lecturas que llegan con la página oculta se ignoran. El GPS en segundo plano llega con la app nativa (fase 3). (Durante la tanda 4 estuvo oculto en la web; se revirtió el 29-11-2026.)

## Rendimiento y datos

- Paginación en listas largas (historial, clientes).
- Resúmenes por periodo (semana, mes, año) calculados en el servidor con funciones SQL o vistas cuando los datos crezcan; en el MVP pueden calcularse en `src/lib/logic` a partir de consultas acotadas por fecha.
- Recorridos GPS guardados como `jsonb` simplificado (un punto cada ≥ 5 m).

## Costes orientativos (fase piloto)

| Servicio | Plan | Coste aprox. |
|---|---|---|
| Supabase | Pro (prod) + Free (dev). Hoy solo hay dev | ~25 $/mes |
| Vercel | Pro (uso comercial) | ~20 $/mes por miembro |
| Dominio | — | ~15 €/año |
| Email transaccional (Resend o Brevo) | Gratis al inicio | 0–20 €/mes |
| Sentry (errores, **pendiente de instalar**) | Developer | 0 € |

El plan Hobby de Vercel no permite uso comercial y el gratuito de Supabase pausa proyectos inactivos: para producción con datos de salud, planes de pago.

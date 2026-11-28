# 02 · Arquitectura

## Visión general

```
iPhone / navegador (PWA)
        │  HTTPS
        ▼
Vercel (Next.js, región fra1) ── server actions / route handlers
        │  @supabase/ssr con la sesión del usuario (anon key + JWT)
        ▼
Supabase (Fráncfort, UE)
  ├─ Auth (email, magic link, MFA TOTP)
  ├─ Postgres con RLS  ← aquí se deciden los permisos
  └─ Storage (fotos de progreso, fase 2)
```

La app **nunca** usa la clave de servicio para peticiones de usuarios: todas las consultas viajan con el JWT del usuario y Postgres aplica las políticas RLS. Así, aunque haya un fallo en la interfaz, un profesional no puede leer datos que el cliente no le ha compartido.

## Entornos

| Entorno | Supabase | Vercel | Para qué |
|---|---|---|---|
| Local | `pulso-dev` | `npm run dev` | Desarrollar con Claude Code |
| Preview | `pulso-dev` | Despliegue automático de cada rama / pull request | Probar en el móvil antes de publicar |
| Producción | `pulso-prod` | Rama `main` | Usuarios reales |

Usamos dos proyectos de Supabase en la nube (no Docker local) porque es más sencillo. Los datos de `pulso-dev` son siempre ficticios.

## Repositorio

- GitHub privado `pulso`, rama principal `main` protegida (solo se cambia mediante pull request).
- Vercel conectado al repositorio: cada push a una rama crea una URL de preview; cada merge a `main` publica en producción.
- Migraciones de base de datos en `supabase/migrations/`, aplicadas con la CLI (`supabase db push`), primero en dev y después en prod.

## Autenticación

- Registro e inicio de sesión con email + contraseña (mínimo 10 caracteres) y casilla de mayor de 18 años.
- **Ahora (piloto):** confirmación de email **desactivada** en Supabase: al registrarte entras directamente en `/hoy`. Sin enlace mágico ni "recuperar contraseña" en la interfaz.
- **Pendiente para el lanzamiento (H11):** SMTP propio, confirmación de email obligatoria y "recuperar contraseña" visible. El código está listo y **desactivado** con variables de entorno de servidor (`src/lib/auth/features.ts`): `AUTH_PASSWORD_RECOVERY=on` muestra "¿Has olvidado tu contraseña?" y habilita `/recuperar`, `/nueva-contrasena` y `/auth/recuperar` (si está apagado dan 404 o vuelven a `/login`); `AUTH_EMAIL_CONFIRMATION=on` ofrece reenviar el enlace en `/verifica-tu-email` y lleva allí a quien intenta entrar sin haber confirmado (además hay que activar *Confirm email* en Supabase). El enlace mágico, opcional.
- Registro: casillas de mayor de 18 años y de aceptación de condiciones y privacidad, desmarcadas; ambas se guardan con fecha en `profiles` (la de condiciones, con su versión).
- **MFA (TOTP) obligatoria para profesionales** antes de ver datos de clientes (nivel de garantía `aal2`). Recomendada para clientes.
- Bloqueo local con PIN de 4 dígitos (como en Pulso v1) opcional, solo como comodidad del dispositivo, nunca como autenticación.
- Al registrarse, un trigger crea la fila en `profiles`. Hacerse profesional crea `professional_profiles` tras aceptar el contrato de encargo.

## Rutas

| Ruta | Acceso |
|---|---|
| `/login`, `/registro`, `/legal/*` | Pública |
| `/hoy`, `/entrenar`, `/actividad`, `/comida`, `/cuerpo`, `/informes`, `/ajustes` | Usuario autenticado |
| `/pro/**` | Usuario con `professional_profiles` y MFA verificada |

El `src/proxy.ts` refresca la sesión de Supabase y redirige según estas reglas (en Next.js 16 el antiguo `middleware.ts` se llama `proxy.ts`; hace lo mismo y se ejecuta en Node.js). Las comprobaciones reales de permisos están en la base de datos.

## PWA

- `manifest.webmanifest` (`src/app/manifest.ts`) con nombre, iconos (192/512, `maskable` y `apple-touch-icon`), `display: standalone`, colores. Pantallas de arranque del iPhone en `public/splash/` enlazadas desde `src/app/layout.tsx`. Iconos y pantallas se regeneran con `node scripts/generate-pwa-assets.mjs` (lista de tamaños en `src/lib/pwa/splash-screens.mjs`).
- Service worker con Serwist (`src/sw/sw.ts`), compilado con esbuild a `public/sw.js` antes de `dev` y `build` (`scripts/build-sw.mjs`; no se sube al repositorio). Se registra solo en producción. Caché de recursos estáticos (cache-first) y página `/offline` precargada. Los datos se leen siempre de Supabase (sin caché offline de datos de salud en el MVP). (Se descartó `@serwist/turbopack` porque su ruta usa `dynamic = "force-static"`, incompatible con `cacheComponents`.)
- *Ajustes › Instalar en tu iPhone* explica "Añadir a pantalla de inicio" (y detecta si ya está instalada).
- Notificaciones web push en fase 2 (en iPhone requieren tener la PWA añadida a la pantalla de inicio).
- GPS: `navigator.geolocation.watchPosition` con la app en primer plano y Wake Lock para mantener la pantalla encendida. El GPS en segundo plano llega con la app nativa (fase 3).

## Rendimiento y datos

- Paginación en listas largas (historial, clientes).
- Resúmenes por periodo (semana, mes, año) calculados en el servidor con funciones SQL o vistas cuando los datos crezcan; en el MVP pueden calcularse en `src/lib/logic` a partir de consultas acotadas por fecha.
- Recorridos GPS guardados como `jsonb` simplificado (un punto cada ≥ 5 m).

## Costes orientativos (fase piloto)

| Servicio | Plan | Coste aprox. |
|---|---|---|
| Supabase | Pro (prod) + Free (dev) | ~25 $/mes |
| Vercel | Pro (uso comercial) | ~20 $/mes por miembro |
| Dominio | — | ~15 €/año |
| Email transaccional (Resend o Brevo) | Gratis al inicio | 0–20 €/mes |
| Sentry (errores) | Developer | 0 € |

El plan Hobby de Vercel no permite uso comercial y el gratuito de Supabase pausa proyectos inactivos: para producción con datos de salud, planes de pago.

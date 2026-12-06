# 04 · Seguridad y permisos

> Actualizado el 29-11-2026. Las tandas 2 y 3 no cambiaron permisos. `rls_checks.sql` pasa en pulso-dev (13 secciones).

## Principio

**La base de datos decide quién ve qué.** La interfaz solo muestra u oculta; aunque tuviera un fallo, Postgres no devolvería datos no autorizados. Por eso todas las consultas de usuarios usan su sesión (anon key + JWT) y nunca la clave de servicio.

## Piezas

| Pieza | Qué hace |
|---|---|
| `pro_can(cliente, alcance)` | Devuelve `true` si el usuario actual es profesional con vínculo **activo**, ha verificado **MFA** (`aal2`) y el cliente activó ese alcance (`training`, `nutrition`, `body`, `activity`, `assign_training`, `assign_nutrition`, `any`) |
| `is_linked(otro)` | Hay vínculo activo en cualquier sentido. Solo para ver nombres y ejercicios o alimentos personalizados |
| Políticas RLS | En las 28 tablas (23 de 0001 + `pro_archived_measurements` de 0008 + `deload_weeks` de 0012 + `goals`, `goal_events` y `push_subscriptions` de 0014). Patrón: "es mío" **o** `pro_can(dueño, bloque)`. Única lectura sin sesión: el catálogo base de alimentos y ejercicios (0009), sin datos personales |
| RPC | `create_invitation`, `accept_invitation`, `set_link_permissions`, `revoke_link`, `log_access`. `save_push_subscription` (0014) guarda la suscripción push del dispositivo para el usuario actual (si el dispositivo era de otra cuenta, pasa a la actual). Son la única forma de crear o cambiar vínculos y permisos. `assign_routine_template` (0007) copia plantillas con los permisos del profesional (SECURITY INVOKER) |

## Matriz de acceso del profesional

| Datos del cliente | Leer | Escribir |
|---|---|---|
| Perfil (nombre) | Con vínculo activo | No |
| Entrenos, series, progreso | `share_training` | No |
| Rutinas asignadas | `share_training` (las que creó él, siempre) | `can_assign_training` |
| Comidas y marcas | `share_nutrition` | No |
| Objetivos (incluido el tipo de objetivo, 0011) y plan por comidas | `share_nutrition` o `can_assign_nutrition` | `can_assign_nutrition` |
| Ajustes de adherencia (objetivo de cumplimiento, comidas libres) | `share_nutrition` o `can_assign_nutrition` | No |
| Meal prep: lotes y plan de la semana (0016) | `share_nutrition` o `can_assign_nutrition` | `can_assign_nutrition` (lo crea como «propuesto»). Solo cambia o borra los lotes que creó él y las tomas que el cliente aún no ha respondido |
| Meal prep: si lo siguió o no (`prep_answers`, 0017) | Solo `share_nutrition` (dato de cumplimiento, como las marcas) | Nunca (solo el cliente responde) |
| Medidas y pliegues | `share_body` | Insertar mediciones de consulta con `share_body` |
| Actividades y recorridos | `share_activity` | No |
| Notas privadas | Solo las suyas | Con vínculo activo. Archivadas (cliente borrado): solo leer y eliminar |
| Mediciones en consulta archivadas (`pro_archived_measurements`) | Solo las suyas | No (solo eliminar) |
| Metas (0014) | Las de constancia, distancia y fuerza con `share_training`; las de cuerpo y nutrición con `share_nutrition` (columna `block` + `pro_can`). El progreso solo usa los bloques que también se comparten (Cuerpo, Actividad). **Metas libres (0015): nunca** | No |
| Celebraciones de metas y suscripciones push | Nunca | No |
| Comentarios | Solo su conversación con el cliente (`pro_id`), con vínculo activo | En su conversación, con vínculo activo |

## Ciclo de vida del vínculo

1. `create_invitation()` → código de 8 caracteres, válido 14 días. Exige sesión `aal2` (migración 0006).
2. `accept_invitation(código)` → vínculo activo **sin permisos** (o reactivado y con permisos a cero si estaba terminado). Si ya hay un vínculo activo con ese profesional devuelve `already_linked` y no toca nada.
3. `set_link_permissions(link, {...})` → solo el cliente. Cada cambio queda en `consent_events`.
4. `revoke_link(link)` → cliente o profesional. Pone permisos a cero, registra el evento y pasa la propiedad de las rutinas asignadas al cliente. Las notas privadas siguen siendo del profesional.

## Registro de accesos

Cada vez que el panel profesional carga un bloque de un cliente, el servidor llama a `log_access(cliente, bloque)` (como mucho un registro cada 30 minutos por bloque). El cliente lo ve en *Ajustes › Accesos a mis datos*.

La pestaña **Metas** (tanda 6) registra `training` y/o `nutrition` según los bloques que muestra, y además `body` o `activity` si lee esos datos para calcular el progreso.

En el panel (H9): la lista de clientes registra los bloques que usa para el semáforo (nutrición, entrenamiento, cuerpo y actividad, si se comparten) y cada pestaña de la ficha registra el suyo. Se registra **antes** de leer los datos; si el registro falla, no se muestran. Los enlaces a las pestañas no se precargan y el registro espera a la navegación real.

## MFA

`pro_can` exige `aal2`. En la app:
- Al activar el modo profesional, pedir el registro de TOTP (Supabase Auth MFA) antes de mostrar `/pro`.
- Si la sesión es `aal1`, pedir el código antes de entrar en `/pro`.
- Implementado en `src/lib/auth/pro.ts` (`requireProSession`): sin alta → `/ajustes/profesional`; sin TOTP → `/pro/seguridad`; con TOTP y `aal1` → `/pro/verificar`.
- En desarrollo puede ser incómodo: no lo desactives en SQL; usa una app de autenticación también para las cuentas de prueba.

## Cómo probar los permisos

1. Aplica las migraciones en **pulso-dev**.
2. Ejecuta `npx supabase db query --remote --yes -f supabase/tests/rls_checks.sql` (o pégalo en el *SQL Editor* de pulso-dev).
3. Debe terminar con `OK: todas las pruebas de permisos han pasado`. Todo se deshace al final (`rollback`).
4. Si Claude Code añade una tabla o cambia una política, debe añadir su prueba a este archivo.

Las pruebas cubren: vínculo sin permisos, intento del profesional de darse permisos, permiso por bloque, MFA, terceros sin acceso, asignar rutina con y sin permiso, historial de consentimiento, registro de accesos, revocación y acceso anónimo. Desde H9 (sección 11): ajustes de adherencia, aislamiento de comentarios entre profesionales, asignación de plantillas, notas privadas, mediciones en consulta, objetivos con y sin permiso y lo que conserva el profesional al terminar el vínculo. Desde 0008 (sección 12): borrado de cuenta del cliente (se borran sus datos, se conservan bloqueadas las notas y mediciones en consulta del profesional, nadie más las ve, no se pueden editar ni crear a mano) y que el usuario no puede falsear su aceptación de condiciones. Desde 0009/0010 (sección 13): el rol anónimo solo lee alimentos y ejercicios base y solo las columnas permitidas. Desde 0012 (sección 14): semanas de descarga (solo lunes; el cliente las marca, el profesional con permiso de entrenamiento solo las ve, nadie más), entrenos sin duplicar por `client_ref`, máximo de opciones del plan y que anónimo no lee `foods.barcode`.

## Otras medidas

- `.env.local` y claves fuera del repositorio. Secretos de producción solo en Vercel.
- Cabeceras de seguridad en `next.config.ts`, definidas en `src/lib/security/headers.ts` (con tests): CSP (solo el propio dominio, Supabase y las teselas de OpenFreeMap; `frame-ancestors 'none'`; `script-src` necesita `'unsafe-inline'` por los scripts de hidratación de Next), `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (`geolocation=(self)`, `screen-wake-lock=(self)`, `camera=(self)` para el escáner de códigos de barras, micrófono desactivado), `X-Content-Type-Options`, `Cross-Origin-Opener-Policy` y HSTS en producción. El test de GPS de Playwright falla si aparece cualquier violación de CSP.
- Service worker (`src/sw/sw.ts`): guarda en caché archivos estáticos (`/_next/static`, iconos, pantallas de arranque, worker del mapa) y la página `/offline`. Única excepción (tanda 4): la copia de `/entrenar` y `/entrenar/sesion` (rutinas y referencia «Anterior»; sin comidas, peso ni medidas) para entrenar sin cobertura, que se borra al cerrar sesión. Nunca otras páginas, datos de pantallas, `/api`, Supabase ni teselas del mapa (test `e2e/pwa.spec.ts`).
- Entrenos terminados sin red: en `localStorage` del teléfono, ligados al usuario, solo hasta que el servidor los confirma (borrador temporal, CLAUDE.md regla 7).
- Escáner: la imagen de la cámara no sale del teléfono; Open Food Facts solo recibe el código de barras desde el servidor de Pulso.
- Panel profesional: la pestaña *Resumen* registra `log_access` de cada bloque compartido antes de leerlo y no usa los que no se comparten.
- Contraseñas: mínimo 10 caracteres. La protección de contraseñas filtradas de Supabase Auth hay que comprobarla al crear `pulso-prod`.
- Excel: se genera en el dispositivo; los datos no salen hacia ningún servicio. El paquete `xlsx` viene del CDN oficial de SheetJS con versión fijada (revisarlo en la auditoría).
- Caché de pantallas (`"use cache: private"`): solo en la memoria del navegador del propio usuario; se vacía al guardar o recargar. No es almacenamiento persistente de datos de salud.

**Pendiente** (ver ROADMAP):
- Copias de seguridad diarias (Supabase Pro en `pulso-prod`) y prueba de restauración antes del lanzamiento.
- Sentry sin datos personales (`sendDefaultPii: false`, filtrar cuerpos de peticiones): **no instalado todavía**.
- Auditoría externa de RLS y autenticación antes de meter datos reales de terceros (preparar `docs/AUDITORIA.md`, H11).
- Cambiar la clave secreta de Supabase (rotarla) antes de producción.

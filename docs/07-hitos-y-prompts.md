# 07 · Hitos y prompts para Claude Code

> **Documento histórico (actualizado el 29-11-2026).** Es el plan original. H0–H9 están hechos; H10 casi entero (entrega 8A); H11 pendiente (pasa a la entrega 8B y a la auditoría). El estado vivo y los pendientes están en [`ROADMAP.md`](ROADMAP.md) y lo hecho en [`CHANGELOG.md`](../CHANGELOG.md).
>
> **Ya no aplica:** "deja que primero proponga un plan" y "haz merge tú": desde el 28-11-2026 Claude Code trabaja de forma autónoma y fusiona él mismo cuando todo está en verde (ver CLAUDE.md). Las entregas no coincidieron 1:1 con los hitos; la correspondencia está en cada uno.

| Hito | Estado | Entrega |
|---|---|---|
| H0 · Esqueleto | ✅ Hecho | 0 |
| H1 · Cuentas y perfil | ✅ Hecho, simplificado (sin confirmación de email ni recuperar contraseña visibles hasta 8B) | 1 |
| H2 · Lógica portada | ✅ Hecho (repartido entre las entregas 2, 3 y 4) | 2–4 |
| H3 · Entrenar | ✅ Hecho | 2 |
| H4 · Comida y adherencia | ✅ Hecho (+ tipo de objetivo en tanda 2, categorías en correcciones) | 3 |
| H5 · Cuerpo | ✅ Hecho (+ tabla y Excel en tanda 3) | 4 |
| H6 · Actividad, Hoy, Calendario e Informes | ✅ Hecho (Actividad rediseñada en tanda 2; Informes rehechos en tanda 3) | 4 |
| H7 · Importar el Pulso v1 | ✅ Hecho | 5 |
| H8 · Modo profesional y vinculación | ✅ Hecho | 6 |
| H9 · Panel del profesional | ✅ Hecho | 7 |
| H10 · PWA, legal y pulido | 🟡 Casi: falta Sentry y la revisión completa de accesibilidad | 8A |
| H11 · Preparar el piloto | ⏳ Pendiente | 8B |

Texto original:

Cada hito es una rama y un pull request. Pega el prompt en Claude Code, deja que **primero proponga un plan**, revísalo y dile "adelante". Al terminar: pruébalo en la URL de preview de Vercel desde el móvil y, si todo va bien, haz merge.

> Consejo: empieza cada hito en una sesión nueva de Claude Code (`/clear`) para que lea `CLAUDE.md` y los documentos sin arrastrar contexto viejo.

---

## H0 · Esqueleto del proyecto

**Prompt**
```
Lee CLAUDE.md y docs/02-arquitectura.md. Crea la rama feat/esqueleto y monta el proyecto:
Next.js (App Router, TypeScript estricto, src/), Tailwind, shadcn/ui, ESLint, Vitest y Playwright,
la estructura de carpetas de CLAUDE.md, los clientes de Supabase con @supabase/ssr (server y browser),
src/proxy.ts (el antiguo middleware.ts de Next.js) que refresca la sesión, y un layout de cliente con la barra inferior de pestañas
(Hoy, Entrenar, Actividad, Comida, Cuerpo, Informes) con páginas vacías. Usa los colores por sección
de legacy/pulso-v1.html, modo claro y oscuro. Añade los scripts lint, typecheck y test al package.json.
Primero enséñame el plan; después impleméntalo y explícame cómo arrancarlo en local.
```
**Hecho cuando:** `npm run dev` muestra las pestañas en el móvil (390 px), `lint`, `typecheck` y `test` pasan y el preview de Vercel funciona.

---

## H1 · Cuentas y perfil

**Prompt**
```
Lee docs/01-producto.md, docs/02-arquitectura.md y supabase/migrations. Rama feat/auth.
Implementa registro con email y contraseña (mínimo 10 caracteres), inicio de sesión, enlace mágico,
verificación de email, cierre de sesión y recuperación de contraseña, con Supabase Auth.
Redirecciones en src/proxy.ts: sin sesión → /login; con sesión → /hoy. Pantalla Ajustes con nombre editable
(profiles) y botón "Borrar mi cuenta" (pide confirmación escribiendo BORRAR; implementa el borrado en una
route handler de servidor que use la service role SOLO ahí y verifique la sesión del usuario).
Genera los tipos con supabase gen types y úsalos. Textos en español. Tests de Playwright del registro y login
con un usuario de prueba de pulso-dev.
```
**Hecho cuando:** te registras desde el móvil, recibes el email, entras, cambias tu nombre y puedes borrar una cuenta de prueba.

---

## H2 · Lógica portada con tests (antes de las pantallas)

**Prompt**
```
Lee docs/05-logica-de-negocio.md y la lógica de legacy/pulso-v1.html (funciones suggest, mealRaw/mealEval,
dayEval, adhStats, periodSum, freqDue, paceText, actKcal, volumen y 1RM). Rama feat/logica.
Pórtalas a funciones puras y tipadas en src/lib/logic/ (sin acceso a base de datos: reciben datos y devuelven
resultados), con nombres en inglés y tests de Vitest que cubran cada regla y los casos límite
(compensación, comidas libres por encima de 2, ayuno sin mínimo de kcal, semana que empieza en lunes,
cambio de mes). No cambies ninguna regla: si ves algo dudoso, apúntalo en tu resumen.
```
**Hecho cuando:** todos los tests pasan y el resumen lista cualquier duda sobre las reglas.

---

## H3 · Entrenar

**Prompt**
```
Lee docs/01, 03 y 05 (sección Entrenamiento). Rama feat/entrenar. Implementa la pestaña Entrenar:
lista de rutinas propias y asignadas (etiqueta del profesional), editor de rutinas (ejercicios en orden,
series, reps, descanso con las opciones de docs/05, superserie, nota, alternativa), selector de ejercicios
con búsqueda y grupos y creación de ejercicios propios. Sesión de entreno: tabla de series con Anterior,
kg, reps, RPE y check; temporizador de descanso automático al marcar, campana y Wake Lock; sugerencia de
progresión; descartar y terminar. Historial, detalle, editar y borrar entrenos (confirmación dentro de la
app, nunca confirm()). Registrar entreno pasado con fecha, hora y duración. Guarda en workouts y
workout_sets. La sesión en curso se guarda en localStorage solo como borrador hasta terminar.
```
**Hecho cuando:** haces un entreno completo de tu rutina en el móvil, suena la campana, se guarda y aparece en el historial; puedes registrar uno de ayer y editarlo.

---

## H4 · Comida y adherencia

**Prompt**
```
Lee docs/01, 03 y 05 (Nutrición). Rama feat/comida. Pestaña Comida: navegación por días, totales y macros
del día frente al objetivo, tres tomas (desayuno, comida, cena) con alimentos anotados, objetivo de la toma,
veredicto automático con motivo, marca manual (Cumplida, Ayuno, No, Libre) y "Ver plan". Buscador de
alimentos (base, propios y recientes), cantidad en gramos con cálculo en vivo, añadido rápido y crear
alimento. Veredicto del día con compensación. Tarjeta Resumen con Semana/Mes/Año, navegación de periodos,
4 indicadores, gráfico de kcal con línea de objetivo, tira semanal y kcal restantes de la semana.
Ajustes: objetivos diarios y editor del plan por comidas (meal_plans, meal_plan_items) con "Repartir
mi objetivo 20/40/40". Usa las funciones de src/lib/logic.
```
**Hecho cuando:** anotas un día real y los veredictos coinciden con los del Pulso actual para los mismos datos.

---

## H5 · Cuerpo

**Prompt**
```
Lee docs/03 y 05 (Cuerpo). Rama feat/cuerpo. Pestaña Cuerpo: último peso con variación a 7 y 30 días,
botones Registrar peso / Registrar medidas (formularios separados) y formulario completo con pliegues ISAK
(8 sitios, guarda sumatorio), gráfico de evolución por medida con modos Cada registro / Por semanas /
Por meses, mini gráficos por medida, tabla de seguimiento por periodo y frecuencia de recordatorio
independiente para peso y medidas, con aviso en Hoy y Cuerpo. Editar y borrar registros.
```
**Hecho cuando:** registras peso y medidas, ves las líneas y el aviso desaparece al registrar.

---

## H6 · Actividad, Hoy, Calendario e Informes

**Prompt**
```
Lee docs/05 (Actividades y Calendario). Rama feat/actividad-informes. Actividad: deportes de docs/05,
grabación con GPS en primer plano (filtros de docs/05, pausa con segmentos, Wake Lock, botón
"Comprobar el GPS"), mapa del recorrido con MapLibre y teselas con atribución, registro manual y de días
pasados, editar y borrar. Hoy: kcal restantes y macros, accesos rápidos, semana (entrenos, km, minutos),
cumplimiento del plan, calendario mensual con puntos por tipo y detalle del día, últimos registros.
Informes: Semanal/Mensual (12 periodos) con sesiones, horas, km por deporte, volumen, progreso por
ejercicio (1RM y peso máximo), cumplimiento del plan, kcal y proteína con objetivo, peso y cintura.
```
**Hecho cuando:** grabas una salida real al aire libre y aparece en el calendario y en los informes.

---

## H7 · Importar el Pulso v1

**Prompt**
```
Lee la tabla "Correspondencia con el Pulso v1" de docs/03-modelo-de-datos.md. Rama feat/importar.
En Ajustes añade "Importar desde Pulso v1": el usuario sube el JSON exportado, la app muestra un resumen
(cuántos entrenos, comidas, medidas, actividades, rutinas) y al confirmar lo importa en una server action
con la sesión del usuario, por lotes, sin duplicar si se importa dos veces (usa los ids originales como
clave de deduplicación). Añade un test con un JSON de ejemplo anonimizado.
```
**Hecho cuando:** importas tu copia real y ves tu historial completo en v2.

---

## H8 · Modo profesional y vinculación

**Prompt**
```
Lee docs/01 (Roles, Vinculación), docs/04 completo y docs/06 (textos base). Rama feat/vinculacion.
1) "Activar modo profesional" en Ajustes: formulario (tipo, nº de colegiado opcional, cualificación,
nombre comercial), aceptación del contrato de encargo v1 y alta obligatoria de MFA TOTP.
2) Profesional: generar código de invitación (RPC create_invitation), ver y borrar invitaciones.
3) Cliente: "Mis profesionales" con campo de código (RPC accept_invitation), pantalla de permisos con los
interruptores apagados (texto de docs/06), cambios con RPC set_link_permissions, terminar vínculo con
revoke_link, y "Accesos a mis datos" (access_logs) e historial de consentimiento.
Nunca escribas en client_links directamente. Añade a supabase/tests/rls_checks.sql cualquier caso nuevo.
```
**Hecho cuando:** con dos cuentas de prueba, el cliente acepta, activa solo "Cuerpo" y el profesional no puede ver nada más (comprobado también con `rls_checks.sql`).

---

## H9 · Panel del profesional

**Prompt**
```
Lee docs/01 (Seguimiento, Pantallas) y docs/04 (matriz de acceso). Rama feat/panel-pro. Sección /pro
(exige profesional y sesión aal2): lista de clientes con semáforo (adherencia de la semana frente a su
objetivo, entrenos hechos, último registro, tendencia de peso) y alertas de docs/01. Ficha del cliente con
pestañas según permisos (Entrenamiento, Nutrición, Cuerpo, Actividad): al cargar cada una llama a
log_access. Plantillas de rutinas y asignación a clientes (copia la plantilla en una rutina con client_id),
objetivos y plan por comidas del cliente, registrar mediciones ISAK en consulta, notas privadas y
comentarios. Si un permiso no está activo, muestra "El cliente no comparte este bloque" sin pedirlo.
Diseño útil en escritorio y en móvil.
```
**Hecho cuando:** el profesional piloto puede asignarte una rutina y un plan, ver tu adherencia y registrar una medición, y tú ves el acceso en tu registro.

---

## H10 · PWA, legal y pulido

**Prompt**
```
Rama feat/pwa-legal. Manifest e iconos (incluido apple-touch-icon), service worker con Serwist
(caché de estáticos y página offline, sin cachear datos de salud), instrucciones "Añadir a pantalla de
inicio" para iPhone. Páginas /legal/privacidad, /legal/condiciones, /legal/profesionales (contrato de
encargo v1) y /legal/cookies con los borradores que te pasaré, aviso permanente de docs/06 en Ajustes,
casilla de mayoría de edad y aceptación en el registro. Cabeceras de seguridad (CSP, X-Frame-Options,
Referrer-Policy, Permissions-Policy con geolocation=self). Sentry sin datos personales. Revisión de
accesibilidad (etiquetas, contraste, tamaños táctiles).
```
**Hecho cuando:** se instala en el iPhone con icono propio, las páginas legales están enlazadas y el GPS funciona desde la app instalada.

> **Entrega 8A (hecha):** PWA (iconos, pantallas de arranque, service worker, página offline, instrucciones de instalación), páginas legales en borrador, aviso de bienestar, aceptación de condiciones en el registro, cabeceras de seguridad, borrado de cuenta que conserva lo del profesional (migración 0008) y recuperación de contraseña / confirmación de email listas tras variables de entorno. Quedan de H10: Sentry y la revisión completa de accesibilidad.

---

## H11 · Preparar el piloto

```
Rama chore/piloto. Revisa todo el código buscando problemas de seguridad: uso de la service role,
políticas RLS de cada tabla, validación con zod en todas las server actions, datos de salud en logs,
secretos en el repositorio. Ejecuta rls_checks.sql y los tests. Prepara un documento docs/AUDITORIA.md
con lo revisado y lo pendiente para que lo revise un desarrollador externo.
```
**Pendiente de acceso para el lanzamiento** (decidido en H1; ahora en la entrega 8B del ROADMAP): configurar SMTP propio (Resend o Brevo), volver a activar *Confirm email* en Supabase y las plantillas de `token_hash`, mostrar el enlace "¿Has olvidado tu contraseña?" en `/login` (el flujo ya está programado) y valorar el enlace mágico.

Después: aplicar migraciones en **pulso-prod**, configurar el dominio, crear tu cuenta real, importar tus datos e invitar a tu entrenador.

---

## Fase 2 (después del piloto)

> Lista actualizada en [`ROADMAP.md`](ROADMAP.md). La importación del Pulso v1 y los informes ya están hechos.

- **Pagos:** Stripe Billing para profesionales por tramos de clientes, portal de cliente, webhook en `src/app/api/stripe/webhook` (único sitio con service role), tabla `subscriptions`, límites de clientes por plan.
- Notificaciones web push (recordatorios de registro, comentario nuevo).
- Informes PDF para consulta, chat, plantillas compartidas, % graso por fórmulas ISAK y somatotipo.

## Fase 3

App nativa con Expo (React Native) reutilizando la lógica de `src/lib/logic` y Supabase: GPS en segundo plano, HealthKit / Health Connect y push nativo. Catalán e inglés con `next-intl`.

---

## Cómo pedir cambios y arreglar errores

- **Error en pantalla:** copia el mensaje exacto (o la consola del navegador) y dile: "Al hacer X pasa Y. Esperaba Z. Este es el error: …".
- **Cambio de comportamiento:** referencia el documento ("según docs/05, el día debería…") y pide que actualice el documento si cambia la regla.
- **Antes de aceptar cambios de base de datos:** pide "explícame en lenguaje sencillo qué cambia esta migración y qué permisos afecta".
- **Si se lía:** `/clear` y vuelve a empezar el hito con el prompt original más lo que falló.

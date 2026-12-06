# CLAUDE.md · Pulso

Lee este archivo al empezar cada sesión. Contiene las reglas del proyecto.

## Qué es Pulso

App de entrenamiento y nutrición con dos roles en **una sola app**:

- **Cliente:** registra entrenos (rutinas, series, kg, reps, RPE, descansos), actividades, comidas con adherencia a su plan, peso, medidas y pliegues ISAK. Puede usarla sin profesional.
- **Profesional** (entrenador o dietista-nutricionista): tiene clientes vinculados, les asigna rutinas y planes por comidas y ve **solo lo que cada cliente le comparte**.

Documentación completa en `docs/`. Antes de implementar un hito, lee los documentos que cite.
La lógica de negocio que ya funciona está en `legacy/pulso-v1.html` y descrita en `docs/05-logica-de-negocio.md`: porta esas reglas, no las reinventes.

## Quién trabaja contigo

Fernando es el dueño del producto. Es jurista, no desarrollador.
- **Trabaja de forma autónoma.** No le pidas confirmación ni le enseñes el plan antes de empezar: toma tú las decisiones técnicas con buen criterio y ejecuta.
- **Pregunta solo** si una decisión afecta a **datos reales de usuarios**, a **producción** o a **pagos**. Para lo demás, decide tú y explica en el resumen final qué decidiste y por qué.
- Al final de cada tarea, explícale en **español** y en lenguaje sencillo qué has hecho y qué tiene que probar.
- Si has decidido algo sobre **permisos, datos de salud o borrado de datos**, incluye siempre en el resumen final un apartado **"Decisiones de privacidad"** que lo explique.
- Cuando necesites que él haga algo fuera del código (Supabase, Vercel, GitHub), dale los pasos exactos.

## Stack

- **Next.js 16** (App Router) + **TypeScript** estricto + **Tailwind CSS** + componentes **shadcn/ui**.
- **Supabase** (un solo proyecto por ahora: `pulso-dev`, eu-west-1): Postgres con RLS y Auth (email y contraseña; MFA TOTP obligatoria para profesionales). Enlace mágico y Storage sin usar. Cliente con `@supabase/ssr`.
- **Vercel** para el despliegue (región de funciones `dub1`, Dublín, junto a Supabase eu-west-1; fijada en `vercel.json`).
- **PWA**: manifest + service worker (Serwist). Instalable en iPhone desde Safari.
- Validación con **zod**. Fechas con `date-fns` y zona `Europe/Madrid`. Gráficos con **Recharts**. Mapas con **MapLibre** + teselas de OpenFreeMap. Excel con **SheetJS** (`xlsx`, paquete del CDN oficial de SheetJS), generado en el dispositivo.
- Tests: **Vitest** para lógica pura (`src/lib/logic`), **Playwright** para flujos críticos.
- Next.js 16 ha cambiado convenciones: lo que antes era `middleware.ts` ahora es `src/proxy.ts`. Antes de usar una API de Next, consulta `node_modules/next/dist/docs/` (ver `AGENTS.md`).

## Estructura

```
src/
  app/
    (auth)/           login, registro, verifica-tu-email, recuperar y nueva-contrasena (estas dos tras interruptor)
    (cliente)/        hoy, entrenar, actividad, comida (+ comida/meal-prep), cuerpo, metas (6 pestañas; /informes redirige a /hoy; + /metas/revision), ajustes
                      cada sección: page.tsx, data.ts (lecturas), actions.ts (server actions), _components/
                      entrenar|actividad|comida|cuerpo/informes = informes de la sección (el consolidado está en comida/entrenar)
                      comida/alimentos = base de datos de alimentos · actividad/importar = importar GPX/TCX
    pro/              panel del profesional: clientes y ficha ([id]/resumen|entrenamiento|nutricion|cuerpo|actividad|notas|comentarios),
                      plantillas, invitar, archivo, seguridad (alta MFA), verificar (código MFA)
    legal/            privacidad, condiciones, profesionales (contrato de encargo), cookies (borradores)
    auth/             rutas de los enlaces de email (confirm, recuperar)
    api/cuenta/borrar único route handler con clave secreta (borrado de cuenta)
    api/metas/celebraciones  celebraciones de metas pendientes (sesión del usuario, sin clave secreta)
    offline/          página sin conexión de la PWA
  components/         UI reutilizable (ui/ = shadcn; charts, report-ui, excel-button, skeleton, tab-bar…)
  lib/
    supabase/         clientes server/browser/public, admin (solo borrado de cuenta) y tipos generados
    logic/            lógica pura portada del Pulso v1 y nueva (con tests de Vitest)
    validation/       esquemas zod
    auth/             sesión, MFA del profesional (pro.ts), interruptores de email (features.ts)
    security/         cabeceras (CSP…)
    cache.ts          caché privada de pantallas · catalog.ts catálogo base cacheado
    weekly-report.ts  datos del resumen semanal · meal-options-server.ts opciones del plan
    goals-server.ts   metas: progreso y checkGoals al guardar · push.ts envío de notificaciones (web-push)
    meal-prep-server.ts  lecturas del meal prep · food-entries-server.ts insertar varias entradas
  sw/                 service worker (Serwist), compilado a public/sw.js
supabase/
  migrations/         única fuente de verdad del esquema (0001–0017)
  tests/rls_checks.sql pruebas de permisos
e2e/                  tests de Playwright (iPhone 390 px y escritorio)
docs/                 documentación (ROADMAP.md, PRUEBAS.md, 01–07)
```

## Reglas de seguridad (no negociables)

1. **Toda tabla con datos de usuario tiene RLS activada.** Ninguna tabla nueva sin sus políticas en la misma migración.
2. **Nunca** uses `SUPABASE_SERVICE_ROLE_KEY` en código que llegue al navegador ni en server actions de usuario. Solo en webhooks y scripts de administración.
3. Los permisos profesional-cliente se comprueban **en la base de datos** (función `pro_can`), no solo en la interfaz.
4. Los vínculos y permisos solo se modifican mediante las funciones RPC (`accept_invitation`, `set_link_permissions`, `revoke_link`). No añadas políticas de insert/update directas sobre `client_links`.
5. Cuando un profesional abre datos de un cliente, llama a `log_access(client_id, scope)`.
6. Los cambios de esquema van **siempre** en una migración nueva en `supabase/migrations/` (nunca editando una ya aplicada, nunca desde el panel de Supabase).
7. No guardes datos de salud en `localStorage` salvo borradores temporales. No registres datos de salud en logs ni en Sentry.
8. Textos de la app: nada de promesas médicas ("cura", "trata", "diagnostica"). Pulso es una app de bienestar y rendimiento.
9. Interruptores de consentimiento **apagados por defecto**.

## Convenciones

- Código, nombres de tablas y variables en **inglés**. Textos de la interfaz en **español**, escritos directamente en los componentes (`next-intl` aún no está instalado; catalán e inglés están en el ROADMAP).
- Unidades métricas. Números con formato `es-ES`.
- Server Components por defecto; Client Components solo donde haya interacción.
- Mutaciones con **server actions** + zod. Errores mostrados al usuario en español.
- Accesibilidad: etiquetas en formularios, contraste AA, objetivos táctiles de 44 px.
- Diseño mobile-first para el cliente; el panel `/pro` optimizado también para escritorio.
- Colores por sección como en el Pulso actual: gimnasio azul, actividad turquesa, comida verde, cuerpo violeta (variables `--gym`, `--move`, `--food`, `--body`).
- Comidas: **tres tomas** (desayuno, comida, cena). La merienda (`snack`) ya no existe; solo se muestra en datos antiguos importados.
- Toda server action del cliente que guarda datos llama a `revalidatePath("/", "layout")` (ver docs/02 · Velocidad).

## Comandos

```bash
npm run dev            # servidor local en http://localhost:3000
npm run lint           # ESLint
npm run typecheck      # next typegen + tsc (app y service worker)
npm test               # Vitest
npm run build          # compilación de producción (como en Vercel)
npm run test:e2e       # Playwright (necesita .env.local con las claves de pulso-dev)
```

Supabase. ⚠️ En este Mac la CLI apunta por defecto a una base **local de otro proyecto**: usa siempre
`--remote` y comprueba el `Target:` que imprime (debe ser `kwcddvmgkjobkehcizug`, que la CLI llama
"Pulso · production" aunque es **pulso-dev**). En modo agente, las órdenes que escriben piden `--yes`.

```bash
npx supabase migration list --remote                               # ¿está todo aplicado?
npx supabase db push --remote --yes                                # aplicar migraciones nuevas
npx supabase db query --remote --yes -f supabase/tests/rls_checks.sql   # pruebas RLS (se deshacen)
npx supabase gen types typescript --linked > src/lib/supabase/types.ts  # tipos tras cambiar el esquema
```

Rendimiento: `PERF=1 npx playwright test e2e/velocidad.spec.ts --project=iphone`.

## Flujo de trabajo

- Una rama por funcionalidad (`feat/...`, `fix/...`, `docs/...`). Nunca trabajes directamente en `main`.
- Antes de lint/typecheck, busca copias duplicadas con " 2" en el nombre (las crea la sincronización
  del Escritorio): si son idénticas al original (`cmp`), bórralas; si no, avisa.
- Antes de dar una tarea por terminada: `lint`, `typecheck`, `test` y `build` en verde. Si hay
  migraciones nuevas: aplicarlas en pulso-dev y pasar `rls_checks.sql`.
- Commits pequeños con mensajes en español claros ("Añade registro de series con RPE").
- Con todo en verde: sube la rama, crea el pull request y **fusiónalo en `main`** tú mismo (Vercel lo publica). No esperes a que Fernando lo apruebe. Después borra la rama en local y en GitHub.
- Al terminar: resume cambios, cómo probarlos y qué debe hacer Fernando (por ejemplo, aplicar una migración).
- Si cambias el esquema, regenera los tipos y actualiza `docs/03-modelo-de-datos.md`.
- Mantén al día `CHANGELOG.md` (qué se hizo), `docs/ROADMAP.md` (estado y pendientes; apunta ahí lo que quede pendiente) y `docs/PRUEBAS.md` si cambia lo que hay que probar.
- Mientras no exista `pulso-prod`, `main` se publica conectado a pulso-dev (ver «Datos de prueba en pulso-dev»).

## Datos de prueba en pulso-dev (no negociable)

pulso-dev tiene ahora **usuarios de prueba reales** (conocidos de Fernando) con sus propios datos.
Trátalos como datos de producción:

- **Nunca** reinicies la base de datos (`supabase db reset`, ni `--linked` ni `--remote`), ni la vacíes con `truncate` o `delete` masivos.
- **Nunca** borres usuarios ni datos que no hayas creado tú en esa misma tarea.
- En los tests (Playwright, scripts, SQL) usa **siempre emails `test+…@example.com`**
  (`createTestUser()` / `testEmail()` de `e2e/helpers/users.ts`) y **borra siempre sus usuarios al
  terminar, también si el test falla**: nunca crees un usuario fuera de esos helpers, y bórralo en
  `afterEach` o en un `finally`. Además `e2e/global-teardown.ts` borra al final todos los usuarios de
  la ejecución y `e2e/global-setup.ts` los que dejaran ejecuciones cortadas. `deleteTestUser` se
  niega a borrar un usuario cuyo email no sea `test+…@example.com`.
- Después de lanzar tests e2e, comprueba que no queda ningún usuario `test+…@example.com` en pulso-dev.
- `supabase/tests/rls_checks.sql` crea sus usuarios `test+…@test.local` dentro de una transacción que se deshace.
- No consultes ni copies los datos de esos usuarios salvo que Fernando lo pida para resolver un problema concreto.

## Definición de "hecho"

- Cumple lo pedido y, si es un hito del plan, sus criterios en `docs/07-hitos-y-prompts.md`.
- Funciona en móvil (390 px) y escritorio, en modo claro y oscuro.
- Las políticas RLS afectadas se han probado con `supabase/tests/rls_checks.sql` o tests equivalentes.
- Sin claves ni datos personales en el repositorio.

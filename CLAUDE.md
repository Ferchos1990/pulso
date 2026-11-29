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
- **Supabase**: Postgres, Auth (email + magic link, MFA TOTP para profesionales), Storage. Cliente con `@supabase/ssr`.
- **Vercel** para el despliegue (región de funciones `dub1`, Dublín, junto a Supabase eu-west-1; fijada en `vercel.json`).
- **PWA**: manifest + service worker (Serwist). Instalable en iPhone desde Safari.
- Validación con **zod**. Fechas con `date-fns` y zona `Europe/Madrid`. Gráficos con **Recharts**.
- Tests: **Vitest** para lógica pura (`src/lib/logic`), **Playwright** para flujos críticos.
- Next.js 16 ha cambiado convenciones: lo que antes era `middleware.ts` ahora es `src/proxy.ts`. Antes de usar una API de Next, consulta `node_modules/next/dist/docs/` (ver `AGENTS.md`).

## Estructura

```
src/
  app/
    (auth)/           login, registro, verificación
    (cliente)/        hoy, entrenar, actividad, comida, cuerpo, informes, ajustes
    pro/              panel del profesional (clientes, plantillas, ajustes pro)
    legal/            privacidad, condiciones, cookies
    api/              solo rutas que no puedan ser server actions (webhooks)
  components/         UI reutilizable (ui/ = shadcn)
  lib/
    supabase/         clientes server/browser y tipos generados
    logic/            lógica pura portada del Pulso actual (con tests)
    validation/       esquemas zod
supabase/
  migrations/         única fuente de verdad del esquema
  tests/
docs/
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

- Código, nombres de tablas y variables en **inglés**. Textos de la interfaz en **español** (preparados para i18n con `next-intl`; catalán e inglés más adelante).
- Unidades métricas. Números con formato `es-ES`.
- Server Components por defecto; Client Components solo donde haya interacción.
- Mutaciones con **server actions** + zod. Errores mostrados al usuario en español.
- Accesibilidad: etiquetas en formularios, contraste AA, objetivos táctiles de 44 px.
- Diseño mobile-first para el cliente; el panel `/pro` optimizado también para escritorio.
- Colores por sección como en el Pulso actual: gimnasio azul, actividad turquesa, comida verde, cuerpo violeta.

## Comandos

```bash
npm run dev            # servidor local en http://localhost:3000
npm run lint           # ESLint
npm run typecheck      # tsc --noEmit
npm test               # Vitest
npm run test:e2e       # tests de extremo a extremo (Playwright)
npx supabase link --project-ref <ref>   # enlazar con el proyecto de Supabase
npx supabase db push   # aplicar migraciones al proyecto enlazado
npx supabase gen types typescript --linked > src/lib/supabase/types.ts
```

## Flujo de trabajo

- Una rama por hito o funcionalidad (`feat/...`, `fix/...`). Nunca trabajes directamente en `main`.
- Antes de dar una tarea por terminada: `lint`, `typecheck` y `test` en verde.
- Commits pequeños con mensajes en español claros ("Añade registro de series con RPE").
- Con todo en verde: sube la rama, crea el pull request y **fusiónalo en `main`** tú mismo (Vercel lo publica). No esperes a que Fernando lo apruebe.
- Al terminar: resume cambios, cómo probarlos y qué debe hacer Fernando (por ejemplo, aplicar una migración).
- Si cambias el esquema, regenera los tipos y actualiza `docs/03-modelo-de-datos.md`.

## Definición de "hecho"

- Cumple los criterios de aceptación del hito en `docs/07-hitos-y-prompts.md`.
- Funciona en móvil (390 px) y escritorio, en modo claro y oscuro.
- Las políticas RLS afectadas se han probado con `supabase/tests/rls_checks.sql` o tests equivalentes.
- Sin claves ni datos personales en el repositorio.

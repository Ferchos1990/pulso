# Pulso

Pulso es una app de entrenamiento y nutrición para **clientes** y **profesionales**
(entrenadores personales y dietistas-nutricionistas). Un cliente puede usarla solo
o vincularse a uno o varios profesionales y decidir qué datos les comparte.

Es una **PWA** (se instala en el iPhone desde Safari) hecha con Next.js 16, Supabase y Vercel.

## Estado (29-11-2026)

- **Hecho:** entregas 0 a 8A, las correcciones y las tandas 2 y 3. La app está completa para un
  piloto: Hoy, Entrenar, Actividad (GPS), Comida (adherencia por tomas y tipo de objetivo), Cuerpo
  (ISAK, tabla y Excel), Informes por sección y consolidado, importación del Pulso v1, modo
  profesional con MFA, vinculación con permisos y panel del profesional.
- **Entorno:** un solo proyecto de Supabase (`pulso-dev`, Irlanda) y Vercel publicando `main`.
  Solo datos de prueba y los de Fernando.
- **Pendiente antes de usuarios reales:** la puesta en producción (entrega 8B), la auditoría de
  seguridad externa y la revisión legal. Ver [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Documentación

| Archivo | Para qué sirve |
|---|---|
| [`CLAUDE.md`](CLAUDE.md) | Reglas para Claude Code (stack, seguridad, comandos, forma de trabajar). Claude Code lo lee solo. |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | **Estado de cada entrega y lista de pendientes.** |
| [`CHANGELOG.md`](CHANGELOG.md) | Qué se hizo en cada entrega y tanda. |
| [`docs/PRUEBAS.md`](docs/PRUEBAS.md) | Lista de comprobación para probar en el iPhone (cliente) y en el ordenador (profesional). |
| [`docs/01-producto.md`](docs/01-producto.md) | Qué hace la app: roles, flujos, pantallas y alcance. |
| [`docs/02-arquitectura.md`](docs/02-arquitectura.md) | Stack, rutas, entornos, velocidad, PWA y despliegue. |
| [`docs/03-modelo-de-datos.md`](docs/03-modelo-de-datos.md) | Tablas, migraciones y notas de uso. |
| [`docs/04-seguridad-y-permisos.md`](docs/04-seguridad-y-permisos.md) | Vínculos, consentimiento, RLS, MFA y registro de accesos. |
| [`docs/05-logica-de-negocio.md`](docs/05-logica-de-negocio.md) | Fórmulas y reglas (adherencia, tipo de objetivo, RPE, ISAK, informes). |
| [`docs/06-legal-rgpd.md`](docs/06-legal-rgpd.md) | Requisitos legales, textos base y lista bloqueante antes del primer usuario real. |
| [`docs/07-hitos-y-prompts.md`](docs/07-hitos-y-prompts.md) | Plan original por hitos (H0–H11), con su estado. Histórico. |
| [`GUIA_PASO_A_PASO.md`](GUIA_PASO_A_PASO.md) | Guía original de montaje de cuentas. Útil para crear `pulso-prod`. |
| `supabase/migrations/*.sql` | Esquema, seguridad (RLS), funciones y datos base: la única fuente de verdad. |
| `supabase/tests/rls_checks.sql` | Pruebas de permisos (se deshacen solas). |
| `legacy/pulso-v1.html` | El Pulso original, referencia de lógica y diseño. |

## Arrancar en local

```bash
npm install
cp .env.example .env.local      # y rellénalo con las claves de pulso-dev
npm run dev                     # http://localhost:3000
```

Comprobaciones antes de fusionar: `npm run lint && npm run typecheck && npm test && npm run build`.
Más comandos en [`CLAUDE.md`](CLAUDE.md#comandos).

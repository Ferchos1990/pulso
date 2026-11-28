# Pulso · paquete de arranque para Claude Code

Pulso es una app de entrenamiento y nutrición para **clientes** y **profesionales**
(entrenadores personales y dietistas-nutricionistas). Un cliente puede usarla solo
o vincularse a uno o varios profesionales y decidir qué datos les comparte.

Este paquete contiene todo lo necesario para empezar a construirla con
**Claude Code + GitHub + Supabase + Vercel**.

## Qué hay aquí

| Archivo | Para qué sirve |
|---|---|
| `GUIA_PASO_A_PASO.md` | **Empieza aquí.** Todos los pasos, de crear las cuentas al lanzamiento. |
| `CLAUDE.md` | Instrucciones permanentes para Claude Code (stack, reglas, comandos). Claude Code lo lee solo. |
| `docs/01-producto.md` | Qué hace la app: roles, flujos, pantallas y alcance del MVP. |
| `docs/02-arquitectura.md` | Stack, estructura de carpetas, entornos y despliegue. |
| `docs/03-modelo-de-datos.md` | Tablas y relaciones explicadas. |
| `docs/04-seguridad-y-permisos.md` | Vínculos, consentimiento, RLS y registro de accesos. |
| `docs/05-logica-de-negocio.md` | Fórmulas y reglas que ya funcionan en el Pulso actual (adherencia, RPE, ISAK…). |
| `docs/06-legal-rgpd.md` | Requisitos legales y textos base (consentimiento, encargo). |
| `docs/07-hitos-y-prompts.md` | Plan por hitos con criterios de aceptación y los prompts para pegar en Claude Code. |
| `supabase/migrations/*.sql` | Esquema, seguridad (RLS), funciones y datos base. |
| `supabase/tests/rls_checks.sql` | Pruebas manuales de permisos. |
| `.env.example` | Variables de entorno necesarias. |
| `legacy/pulso-v1.html` | El Pulso actual (artefacto de Claude) como referencia de lógica y diseño. |

## Orden recomendado

1. Lee `GUIA_PASO_A_PASO.md` entera una vez.
2. Crea el repositorio y copia este paquete dentro.
3. Sigue los hitos de `docs/07-hitos-y-prompts.md` uno a uno con Claude Code.

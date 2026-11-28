# 03 · Modelo de datos

El esquema completo está en `supabase/migrations/`. Este documento explica para qué sirve cada tabla.
Convención: todo en inglés y `snake_case`; fechas de calendario en `date`, momentos en `timestamptz`.

## Identidad y relación profesional

| Tabla | Para qué | Notas |
|---|---|---|
| `profiles` | Una fila por usuario (nombre, idioma) | Se crea sola al registrarse (trigger `handle_new_user`) |
| `professional_profiles` | Datos del profesional | Existir aquí = ser profesional. Guarda la aceptación del contrato de encargo (`dpa_accepted_at`, `dpa_version`) |
| `user_settings` | Ajustes del Pulso v1 | Descanso por defecto, campana, frecuencia de seguimiento de peso y medidas, objetivo de adherencia (80 %), comidas libres por semana (2) |
| `invitations` | Códigos de invitación del profesional | Se crean con `create_invitation()` y caducan a los 14 días |
| `client_links` | Vínculo cliente ↔ profesional y sus permisos | Solo se modifica por RPC. Un cliente puede tener varios profesionales |
| `consent_events` | Historial de cada permiso dado o retirado | Prueba del consentimiento (RGPD art. 7.1) |
| `access_logs` | Cuándo un profesional abrió cada bloque de datos | Lo ve el cliente |
| `pro_notes` | Notas privadas del profesional | El cliente no las ve; el profesional las conserva aunque termine el vínculo |
| `comments` | Comentarios visibles para cliente y profesionales | Asociables a un entreno, día o medición |
| `subscriptions` | Suscripción del profesional (fase 2) | Solo la escribe el webhook de Stripe |

## Entrenamiento y actividad

| Tabla | Para qué |
|---|---|
| `exercises` | Ejercicios base (`owner_id` nulo, con `slug`) y personalizados |
| `routines` | Rutinas. `owner_id` = quién la creó; `client_id` = para quién (nulo = plantilla del profesional) |
| `routine_items` | Ejercicios de la rutina en orden: series, reps (texto "8-12"), descanso, superserie, nota, alternativa |
| `workouts` | Cada entreno realizado (fecha de inicio, duración, rutina de origen) |
| `workout_sets` | Series hechas: kg, reps, RPE. Guarda una copia del nombre del ejercicio |
| `activities` | Correr, remo, bici, pádel… con distancia y recorrido `track` (jsonb) |

## Nutrición

| Tabla | Para qué |
|---|---|
| `foods` | Alimentos base y propios, valores por 100 g |
| `food_entries` | Lo que se come cada día en cada toma (`breakfast`, `lunch`, `dinner`; `snack` solo para datos antiguos) |
| `meal_marks` | Marca manual de una toma: `ok`, `no`, `free` (comida libre), `fast` (ayuno). Manda sobre el cálculo automático |
| `nutrition_goals` | Objetivo diario de kcal y macros |
| `meal_plans` + `meal_plan_items` | Plan por comidas: objetivo de cada toma, mínimo de proteína, opciones y notas. Un plan activo por cliente |

## Cuerpo

| Tabla | Para qué |
|---|---|
| `body_measurements` | Peso, % graso, perímetros y pliegues ISAK en `skinfolds` (jsonb). `created_by` indica si lo registró el cliente o el profesional en consulta |

Claves de `skinfolds` (mm): `subscapular`, `biceps`, `triceps`, `supraspinale`, `iliac_crest`, `abdominal`, `front_thigh`, `medial_calf`.

## Correspondencia con el Pulso v1 (para la importación)

El Pulso actual exporta un JSON (`Ajustes › Descargar copia`) con esta forma:

| Pulso v1 | Pulso v2 |
|---|---|
| `settings.goals {kcal,p,c,f}` | `nutrition_goals` |
| `settings.routines[].items[] {exId,sets,reps,rest,ss,note,alt}` | `routines` + `routine_items` (buscar ejercicio por `slug` = `exId`; si empieza por `c-`, crear ejercicio propio desde `settings.exercises`) |
| `settings.foods[]` | `foods` con `owner_id` del usuario |
| `settings.mealPlan {Desayuno,Comida,Cena}` | `meal_plans` + `meal_plan_items` (`Desayuno→breakfast`, `Comida→lunch`, `Cena→dinner`) |
| `settings.adh {día:{toma:estado}}` | `meal_marks` (`ok→ok`, `no→no`, `libre→free`, `ayuno→fast`) |
| `settings.rest`, `bell`, `checkinW`/`checkin`, `checkinM` | `user_settings` (`semanal→weekly`, `mensual→monthly`) |
| `workouts[] {date,durationSec,exercises[{exId,name,sets[{kg,reps,rpe}]}]}` | `workouts` + `workout_sets` |
| `food {día:[{meal,name,grams,kcal,p,c,f,foodId}]}` | `food_entries` (`Merienda→snack`) |
| `body[] {date,weight,fat,waist,chest,hip,arm,thigh,sfSub,sfBic,sfTri,sfSupra,sfIleo,sfAbd,sfMuslo,sfPier}` | `body_measurements` (`sfSub→subscapular`, `sfBic→biceps`, `sfTri→triceps`, `sfSupra→supraspinale`, `sfIleo→iliac_crest`, `sfAbd→abdominal`, `sfMuslo→front_thigh`, `sfPier→medial_calf`) |
| `activities[] {sport,date,durationSec,distanceM,track,notes}` | `activities` (`correr→run`, `remo→row`, `bici→bike`, `caminar→walk`, `vela→sail`, `padel→padel`, `nadar→swim`, `otro→other`) |
| `settings.profile` (PIN) | No se migra: en v2 hay cuenta real; el PIN local es opcional |

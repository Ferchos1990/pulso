# 03 · Modelo de datos

> Actualizado el 06-12-2026: 31 tablas, migraciones 0001–0017 aplicadas en pulso-dev. Las tandas 2 a 6 se reflejan abajo (`goal_type`; la tanda 3 no cambió el esquema; la tanda 4 añade `deload_weeks` y columnas en `meal_plan_items`, `foods` y `workouts`; la tanda 5 añade `activities.source` y `activities.elevation_gain_m`; la tanda 6 añade `goals`, `goal_events`, `push_subscriptions` y `user_settings.goal_push`; la tanda 7 añade `prep_batches`, `prep_slots` y `prep_answers` para el meal prep).

El esquema completo está en `supabase/migrations/`. Este documento explica para qué sirve cada tabla.

## Migraciones

| Nº | Archivo | Qué hace | Entrega |
|---|---|---|---|
| 0001 | `20261201000001_schema.sql` | Esquema: las 23 tablas iniciales | Paquete inicial |
| 0002 | `20261201000002_security.sql` | `pro_can`, `is_linked`, RLS de todas las tablas y RPC de vínculos | Paquete inicial |
| 0003 | `20261201000003_seed.sql` | Ejercicios y 45 alimentos base del Pulso v1 | Paquete inicial |
| 0004 | `20261201000004_adult_confirmation.sql` | `profiles.adult_confirmed_at` (mayoría de edad, no editable) | 1 · Cuentas |
| 0005 | `20261201000005_import_v1.sql` | `legacy_id` en 7 tablas e `import_v1_rows` | 5 · Importar v1 |
| 0006 | `20261201000006_pro_mode.sql` | Fechas del alta profesional por trigger, `create_invitation` exige `aal2`, `accept_invitation` con `already_linked`, `my_professionals()` | 6 · Modo profesional |
| 0007 | `20261201000007_pro_panel.sql` | `comments.pro_id`, lectura de ajustes de adherencia por el profesional, `assign_routine_template` | 7 · Panel profesional |
| 0008 | `20261201000008_launch.sql` | Aceptación de condiciones, borrado de cuenta que conserva lo del profesional (`pro_archived_measurements`, archivado de `pro_notes`), FK diferida en `routine_items` | 8A · Lanzamiento |
| 0009 | `20261201000009_public_catalog.sql` | Lectura `anon` del catálogo base (alimentos y ejercicios sin dueño) | Correcciones |
| 0010 | `20261201000010_food_categories.sql` | `foods.category` y 50 alimentos base de USDA | Correcciones |
| 0011 | `20261201000011_goal_type.sql` | `nutrition_goals.goal_type` (déficit / mantenimiento / superávit) | Tanda 2 |
| 0012 | `20261201000012_tanda4.sql` | `meal_plan_items.options`, `foods.barcode`, `workouts.client_ref` (índice único por usuario) y tabla `deload_weeks` con RLS | Tanda 4 |
| 0014 | `20261201000014_tanda6_metas.sql` | Tablas `goals` (metas anuales; bloque calculado), `goal_events` (metas o periodos cumplidos) y `push_subscriptions` con RLS; función `save_push_subscription`; `user_settings.goal_push` (apagado por defecto) | Tanda 6 |
| 0015 | `20261201000015_metas_libres.sql` | `goals.kind` admite `free` (meta libre) con `title`, `deadline` y `steps_done`; el profesional no ve las metas libres (política `goals_v_select`) | Metas como pestaña |
| 0016 | `20261201000016_meal_prep.sql` | Tablas `prep_batches` (lotes) y `prep_slots` (plan de la semana) con RLS; trigger `prep_slots_guard` | Tanda 7 |
| 0017 | `20261201000017_meal_prep_answers.sql` | Respuesta del cliente («seguido» / «comió otra cosa») en tabla propia `prep_answers`, que solo ve el profesional con permiso de **ver** nutrición; función `prep_slot_answered`; quita `prep_slots.status` (aún sin datos) | Tanda 7 |
| 0013 | `20261201000013_tanda5.sql` | `activities.source` (gps/manual/file/v1; las existentes se clasifican sin borrar nada) y `activities.elevation_gain_m`; trigger que marca `v1` al importar del v1; `free_meals_per_week` comentado como obsoleto | Tanda 5 |

Nunca se edita una migración aplicada: cada cambio va en una nueva. La tabla `subscriptions` (Stripe) existe pero **no se usa** todavía (fase 2).
Convención: todo en inglés y `snake_case`; fechas de calendario en `date`, momentos en `timestamptz`.

## Identidad y relación profesional

| Tabla | Para qué | Notas |
|---|---|---|
| `profiles` | Una fila por usuario (nombre, idioma, `adult_confirmed_at`) | Se crea sola al registrarse (trigger `handle_new_user`). `adult_confirmed_at` guarda cuándo marcó la casilla de mayor de 18 años (migración 0004); `terms_accepted_at` y `terms_version` guardan cuándo aceptó las condiciones y la política de privacidad y qué versión (migración 0008, `LEGAL_VERSION` en `src/lib/legal.ts`); el usuario solo puede editar `display_name`, `locale` y `birth_year` |
| `professional_profiles` | Datos del profesional | Existir aquí = ser profesional. Guarda la aceptación del contrato de encargo (`dpa_accepted_at`, `dpa_version`) y la declaración de cualificación (`qualification_declared_at`). Las fechas las pone un trigger (migración 0006): la app no puede falsearlas; `dpa_accepted_at` solo se renueva si cambia `dpa_version` |
| `user_settings` | Ajustes del Pulso v1 | Descanso por defecto, campana, frecuencia de seguimiento de peso y medidas, objetivo de adherencia (80 %). `free_meals_per_week` (comidas libres por semana) está **obsoleto** desde la tanda 5: se conserva, pero no se usa. Campana y descanso se cambian en *Ajustes › Entrenamiento*; las frecuencias, en *Cuerpo*. El profesional con `share_nutrition` o `can_assign_nutrition` puede leerlos (no cambiarlos) para el semáforo (migración 0007) |
| `invitations` | Códigos de invitación del profesional | Se crean con `create_invitation()` y caducan a los 14 días |
| `client_links` | Vínculo cliente ↔ profesional y sus permisos | Solo se modifica por RPC. Un cliente puede tener varios profesionales. El cliente los lista con `my_professionals()` (incluye vínculos terminados, con el nombre del profesional) |
| `consent_events` | Historial de cada permiso dado o retirado | Prueba del consentimiento (RGPD art. 7.1) |
| `access_logs` | Cuándo un profesional abrió cada bloque de datos | Lo ve el cliente |
| `pro_notes` | Notas privadas del profesional | El cliente no las ve; el profesional las conserva aunque termine el vínculo. Si el cliente borra su cuenta, la nota queda **archivada** (migración 0008): `client_id` = null, `archived_at` y `former_client_name`; ya no se puede editar (sí leer y eliminar) |
| `pro_archived_measurements` | Mediciones en consulta de clientes que borraron su cuenta | Copia de las `body_measurements` que registró el profesional (migración 0008). Solo su profesional puede leerlas y eliminarlas; nadie puede crearlas ni editarlas (las crea el trigger de borrado) |
| `comments` | Conversación del cliente con cada profesional | `pro_id` (migración 0007) indica con qué profesional es la conversación: la ven el cliente y ese profesional (con vínculo activo y MFA), no los demás profesionales. Asociables a un entreno, día o medición (`target_type`); el panel usa `general` |
| `subscriptions` | Suscripción del profesional (fase 2, **sin usar**) | Solo la escribirá el webhook de Stripe |

## Entrenamiento y actividad

| Tabla | Para qué |
|---|---|
| `exercises` | Ejercicios base (`owner_id` nulo, con `slug`) y personalizados. Los base se pueden leer sin sesión (rol `anon`, solo `id, name, muscle_group, owner_id`; migración 0009) para cachearlos en el servidor |
| `routines` | Rutinas. `owner_id` = quién la creó; `client_id` = para quién (nulo = plantilla del profesional) |
| `routine_items` | Ejercicios de la rutina en orden: series, reps (texto "8-12"), descanso, superserie, nota, alternativa. La clave a `exercises` se comprueba al final de la transacción (`deferrable initially deferred`, migración 0008) para que el borrado de cuenta en cascada no falle |
| `workouts` | Cada entreno realizado (fecha de inicio, duración, rutina de origen) |
| `workout_sets` | Series hechas: kg, reps, RPE. Guarda una copia del nombre del ejercicio |
| `activities` | Correr, remo, bici, pádel… con distancia y recorrido `track` (jsonb). `source` (0013): `gps` (grabada en Pulso), `manual`, `file` (GPX/TCX importado) o `v1` (importada de Pulso v1; un trigger la marca al importar). `elevation_gain_m` (0013): desnivel positivo de las importadas con altitud |
| `deload_weeks` | Semanas de descarga (0012): `user_id` + `week_start` (siempre lunes). Las ve el cliente y el profesional con permiso de entrenamiento; solo el cliente las marca o desmarca |

**Notas de uso (H3 · Entrenar):**
- Rutina propia del cliente: `owner_id = client_id = usuario` e `is_template = false`.
- Al crear una rutina el `id` se genera en el servidor y se inserta **sin** `RETURNING`: la política de lectura `can_view_routine` no ve la fila nueva dentro de la misma sentencia y Postgres rechazaría el insert.
- Guardar rutina o editar entreno: primero se insertan los ejercicios/series nuevos y después se borran los antiguos, para no perder datos si algo falla a mitad.
- La sesión en curso vive en `localStorage` (`pulso:entreno-en-curso:<user_id>`) solo como borrador hasta terminar o descartar; no se guarda nada en la base de datos hasta entonces.
- **Sin cobertura (tanda 4):** un entreno terminado sin red se guarda en `localStorage` (`pulso:entrenos-pendientes:<user_id>`) hasta que el servidor confirma que lo tiene; después se borra. Cada entreno nuevo lleva `client_ref` (uuid generado en el teléfono); `saveWorkout` devuelve el existente si ya llegó, y el índice único `workouts_user_client_ref` impide duplicados aunque haya dos envíos a la vez.
- La referencia «Anterior» de los ejercicios de las rutinas viene con la página de Entrenar (para que esté también sin red).

**Notas de uso (Actividad):**
- `track` es una lista de puntos `[lat, lng, ms]`; el punto que empieza un tramo nuevo tras una pausa lleva un cuarto valor `1` (`[lat, lng, ms, 1]`). Máximo 15 000 puntos por actividad.
- En las actividades grabadas con GPS, `distance_m` se recalcula en el servidor a partir de `track` (sin sumar los huecos entre tramos); el navegador no la envía.
- Al editar una actividad (fecha, duración, distancia, notas) el recorrido grabado se conserva.
- **Importadas de archivo (tanda 5):** el GPX/TCX se lee y filtra en el navegador; el servidor (`saveImportedActivity`) valida el recorrido, recalcula `distance_m`, comprueba duplicados (misma hora de inicio ±1 min y duración parecida) y guarda con `source = 'file'`. El archivo no se sube ni se guarda.
- La grabación en curso vive en `localStorage` (`pulso:actividad-en-curso:<user_id>`) solo como borrador hasta guardar o descartar.
- El mapa usa MapLibre con teselas de OpenFreeMap (datos de OpenStreetMap, con su atribución). Las teselas se piden a `tiles.openfreemap.org` desde el navegador; no se envía el recorrido, solo la zona del mapa que se muestra.

## Nutrición

| Tabla | Para qué |
|---|---|
| `foods` | Alimentos base y propios, valores por 100 g. `barcode` (0012, 8–14 dígitos): código de barras de los alimentos propios creados con el escáner (`source = 'openfoodfacts'`); no se concede al rol anónimo. `category` (0010): `protein`, `carbs_legumes`, `vegetables`, `fruits`, `dairy`, `fats`, `other` (por defecto). 95 base (45 iniciales + 50 de USDA FoodData Central, con «crudo/cocido» en el nombre). Los base se pueden leer sin sesión (rol `anon`, sin `source` ni `created_at`; migración 0009) para cachearlos en el servidor |
| `food_entries` | Lo que se come cada día en cada toma (`breakfast`, `lunch`, `dinner`). **Sin merienda:** `snack` sigue permitido en la columna solo para datos antiguos importados del v1; la app lo muestra aparte («La merienda ya no forma parte de las tomas») : sus kcal suman en el total del día, pero no se evalúa como toma |
| `meal_marks` | Marca manual de una toma: `ok`, `no`, `fast` (ayuno). Manda sobre el cálculo automático. `free` (comida libre) sigue permitido en la columna solo para datos antiguos: desde la tanda 5 la app lo lee como «sin marca» y ya no lo guarda ni lo importa del v1 |
| `nutrition_goals` | Objetivo diario de kcal y macros y tipo de objetivo `goal_type` (`deficit`, `maintenance` por defecto, `surplus`; migración 0011) |
| `meal_plans` + `meal_plan_items` | Plan por comidas: objetivo de cada toma, mínimo de proteína, indicaciones de texto (`items`), notas y **opciones** (`options`, jsonb, 0012: hasta 8 por toma, cada una `{name, foods:[{food_id, name, grams, kcal, protein, carbs, fat}]}`). Un plan activo por cliente |

**Notas de uso (H4 · Comida):**
- Los valores de un registro del buscador (`food_entries` con `food_id`) se calculan en el servidor a partir del alimento y los gramos; el navegador solo envía `food_id` y gramos.
- Añadido rápido: `food_id` nulo y `grams = 0`.
- `meal_marks`: quitar la marca borra la fila (vuelve el cálculo automático).
- Opciones del plan (tanda 4): al guardar, el servidor recalcula los valores de cada alimento con su `food_id` (si quien guarda puede verlo); si no, conserva los enviados. «Anotar opción» (`logPlanOption`) lee la opción del plan guardado (no del navegador) e inserta una entrada por alimento; `food_id` solo si el cliente puede ver ese alimento. «Repetir lo de ayer» (`repeatYesterday`) copia las entradas de esa toma del día anterior.
- Plan por comidas: se edita el plan activo (`meal_plans.active`) y sus tres filas de `meal_plan_items` con upsert. Al crear el plan, el `id` se genera en el servidor y se inserta sin `RETURNING` (misma razón que en las rutinas: `can_view_plan`). «Quitar plan» lo desactiva (`active = false`), no lo borra.
- Alimentos propios: al borrarlos, los registros que los usaban se conservan (`food_id` pasa a nulo).
- Los resúmenes leen `food_entries` y `meal_marks` del periodo por páginas de 1000 filas (límite de la API).

## Meal prep (tanda 7, migraciones 0016 y 0017)

| Tabla | Para qué |
|---|---|
| `prep_batches` | Lotes cocinados de una vez: `name`, `servings` (1–50) e `ingredients` (jsonb, máx. 30: `{food_id, name, grams, kcal, protein, carbs, fat}` del lote **entero**, misma forma que las opciones del plan). Las kcal y macros por ración se calculan (total ÷ raciones), no se guardan. `created_by` = quien lo creó (el cliente o su profesional; nulo si el profesional borró su cuenta) |
| `prep_slots` | Plan de la semana: una fila por `user_id` + `day` + `meal` (desayuno, comida, cena; única). Raciones de un lote (`batch_id`, `servings` 0,25–10) o comida suelta (`batch_id` nulo, `servings` 1). `name` y `foods` (jsonb) guardan **una copia** de lo planificado ya multiplicado por las raciones, para que el historial no cambie si luego se edita o se borra el lote (`batch_id` pasa a nulo). `created_by` ≠ cliente = **propuesto** por el profesional |
| `prep_answers` | Respuesta del cliente a una toma planificada: `status` `followed` (cumplió el meal prep) o `skipped` (comió otra cosa) y `answered_at`. Una por toma (`slot_id` es la clave); se borra con la toma |

**Permisos:** el cliente ve, crea, cambia y borra todo lo suyo. El profesional **ve** lotes y plan con permiso de ver nutrición o de asignar nutrición, y los **propone** (crea y cambia) solo con permiso de asignar nutrición (`pro_can`). Solo cambia o borra los lotes que creó él y las tomas que el cliente **aún no ha respondido** (`prep_slot_answered`, security definer). Las **respuestas** solo las ve el profesional con permiso de **ver** nutrición (son datos de cumplimiento, como `meal_marks`) y solo las escribe el cliente. Cambiar lo planificado de una toma (lote, raciones, nombre o alimentos) la pasa a nombre de quien la cambia y borra su respuesta (trigger `prep_slots_guard`); no se puede mover una toma a otro cliente, día o toma. Probado en `rls_checks.sql`, sección 18.

**Notas de uso:**
- Los valores de los alimentos los recalcula el servidor con el catálogo (`resolveFoods`, como las opciones del plan); el navegador solo elige alimentos y gramos.
- Editar un lote actualiza las tomas **de hoy en adelante** que lo usan y aún no se han respondido; lo pasado y lo respondido no cambia.
- «Cumplí el meal prep» (`followSlot`) lee los alimentos de la toma guardada (no del navegador; el navegador solo puede cambiar los gramos), los anota como `food_entries` normales en esa toma y guarda la respuesta. «Comí otra cosa» (`skipSlot`) solo guarda la respuesta. «Deshacer» borra la respuesta, no lo anotado.
- «Copiar semana anterior» rellena solo las tomas vacías; si el lote ya no existe, la toma se copia como comida suelta. «Vaciar semana» borra las tomas sin responder y conserva las respondidas.

## Metas (tanda 6, migración 0014)

| Tabla | Para qué |
|---|---|
| `goals` | Metas de un año (`year`). `kind`: `frequency` (con `scope` `gym`/`sport`/`all` y `sport`), `distance` (`sport`, km), `strength` (`exercise_id`, `exercise_name`, `method` `max`/`e1rm`), `body` (`measure` `weight`/`waist`/`sum`, `baseline` = valor al crearla) `nutrition` (% de semanas o meses; ya no se crea, solo antiguas) y `free` (meta libre, 0015: `title` = texto, `deadline` = fecha límite opcional del mismo año, `target` = número de pasos —1 si no tiene— y `steps_done` = pasos hechos; `achieved_at` lo pone el usuario a mano). `period`: `week`, `month` o `year`. `target`: valor objetivo. `block` (columna generada): `training` para frecuencia, distancia y fuerza; `nutrition` para cuerpo y nutrición. `achieved_at`: cuándo se cumplió la meta del año. `copied_from`: meta del año anterior de la que se copió. **El progreso no se guarda**: se calcula con los datos existentes (`src/lib/logic/goals.ts`) |
| `goal_events` | Cada meta o periodo cumplido (`period_key`: `Y:2026`, `M:2026-12`, `W:2026-12-07`), una sola vez (único por meta y periodo). `seen_at`: cuándo se vio la celebración en la app |
| `push_subscriptions` | Suscripción push web de cada dispositivo: `endpoint` (único) y las claves públicas del navegador (`p256dh`, `auth`). Sin datos de salud |

**Permisos:** el usuario crea, cambia y borra sus metas. El profesional las **lee** si `pro_can(user_id, block)` (entrenamiento o nutrición), igual que los datos de ese bloque, **salvo las metas libres** (`kind = 'free'`), que solo ve su dueño. `goal_events` y `push_subscriptions` solo los ve el propio usuario. Las suscripciones solo se guardan con `save_push_subscription` (si ese dispositivo estaba a nombre de otra cuenta, pasa a la actual). `user_settings.goal_push` es el interruptor de los avisos (apagado por defecto).

**Notas de uso:**
- `checkGoals` (`src/lib/goals-server.ts`) se llama al guardar un entreno, una actividad, una medida o una comida: calcula las metas de ese tipo del año actual, apunta en `goal_events` las recién cumplidas y, si `goal_push` está activo, envía el aviso (`src/lib/push.ts`, librería `web-push`, con la sesión del usuario). Nunca hace fallar el guardado.
- Las celebraciones pendientes las lee la app con `GET /api/metas/celebraciones` (sesión del usuario) y las marca como vistas con `POST`.
- Años pasados: solo lectura (las acciones lo impiden); se conservan como archivo.

## Cuerpo

| Tabla | Para qué |
|---|---|
| `body_measurements` | Peso, % graso, perímetros y pliegues ISAK en `skinfolds` (jsonb). `created_by` indica si lo registró el cliente o el profesional en consulta |

Claves de `skinfolds` (mm): `subscapular`, `biceps`, `triceps`, `supraspinale`, `iliac_crest`, `abdominal`, `front_thigh`, `medial_calf`, y `sum` con el sumatorio de los pliegues registrados (lo calcula el servidor al guardar; si no hay pliegues, `skinfolds` es nulo).

**Notas de uso (Cuerpo):**
- «Registrar peso» rellena solo `weight_kg`; «Registrar medidas» rellena % graso, perímetros y pliegues. Cada registro es una fila; un día puede tener varias.
- Recordatorios en `user_settings.checkin_weight` y `checkin_measures` (`weekly`, `monthly`, `off`). Para el de medidas cuenta cualquier registro con % graso, algún perímetro o pliegues.
- Los registros con `created_by` distinto del cliente aparecen como «en consulta». El cliente puede editarlos y borrarlos (lo permite la política `body_update`/`body_delete`).
- Tabla del histórico y Excel (tanda 3): se calculan a partir de `body_measurements` sin columnas nuevas (`src/lib/logic/body-table.ts`). Si un registro antiguo no tiene `skinfolds.sum`, el sumatorio se calcula al mostrarlo.

## Correspondencia con el Pulso v1 (para la importación)

El Pulso actual exporta un JSON (`Ajustes › Descargar copia`) con esta forma:

| Pulso v1 | Pulso v2 |
|---|---|
| `settings.goals {kcal,p,c,f}` | `nutrition_goals` |
| `settings.routines[].items[] {exId,sets,reps,rest,ss,note,alt}` | `routines` + `routine_items` (buscar ejercicio por `slug` = `exId`; si empieza por `c-`, crear ejercicio propio desde `settings.exercises`) |
| `settings.foods[]` | `foods` con `owner_id` del usuario |
| `settings.mealPlan {Desayuno,Comida,Cena}` | `meal_plans` + `meal_plan_items` (`Desayuno→breakfast`, `Comida→lunch`, `Cena→dinner`) |
| `settings.adh {día:{toma:estado}}` | `meal_marks` (`ok→ok`, `no→no`, `ayuno→fast`; `libre` ya no se importa desde la tanda 5) |
| `settings.rest`, `bell`, `checkinW`/`checkin`, `checkinM` | `user_settings` (`semanal→weekly`, `mensual→monthly`) |
| `workouts[] {date,durationSec,exercises[{exId,name,sets[{kg,reps,rpe}]}]}` | `workouts` + `workout_sets` |
| `food {día:[{meal,name,grams,kcal,p,c,f,foodId}]}` | `food_entries` (`Merienda→snack`) |
| `body[] {date,weight,fat,waist,chest,hip,arm,thigh,sfSub,sfBic,sfTri,sfSupra,sfIleo,sfAbd,sfMuslo,sfPier}` | `body_measurements` (`sfSub→subscapular`, `sfBic→biceps`, `sfTri→triceps`, `sfSupra→supraspinale`, `sfIleo→iliac_crest`, `sfAbd→abdominal`, `sfMuslo→front_thigh`, `sfPier→medial_calf`) |
| `activities[] {sport,date,durationSec,distanceM,track,notes}` | `activities` (`correr→run`, `remo→row`, `bici→bike`, `caminar→walk`, `vela→sail`, `padel→padel`, `nadar→swim`, `otro→other`) |
| `settings.profile` (PIN) | No se migra: en v2 hay cuenta real; el PIN local es opcional |

**Cómo funciona la importación (*Ajustes › Importar desde Pulso v1*, migración 0005):**
- El archivo se lee y se convierte en el navegador (`src/lib/logic/import-v1.ts`); no se guarda en ningún sitio. Se muestra un resumen antes de importar.
- Los datos se envían por lotes a la server action `importV1Batch`, que los vuelve a validar con zod (`src/lib/validation/import.ts`) y llama a `import_v1_rows(p_kind, p_rows)`. La función es `SECURITY INVOKER` (RLS se aplica como en el resto de la app), usa `auth.uid()` como dueño de todo y cada lote es una transacción.
- **Sin duplicados:** `exercises`, `routines`, `workouts`, `activities`, `foods`, `food_entries` y `body_measurements` tienen la columna `legacy_id` (id original del v1) con índice único por usuario. Lo que ya existe se salta. Las entradas de comida o medidas antiguas sin id usan `día#posición`. Las `meal_marks` existentes no se sobrescriben.
- Rutinas: se comprueba antes si existe (sin `ON CONFLICT`, porque la política de lectura no ve la fila nueva; ver notas de H3).
- Ejercicios: base por `slug`; propios (`c-…`) por `legacy_id`. Si un ejercicio ya no existe, la serie se guarda con su nombre y `exercise_id` nulo, y en la rutina se omite.
- Alimentos de un registro: los base del v1 (`b0`, `b1`…) se enlazan por nombre con los alimentos base; los propios (`u-…`) por `legacy_id`.
- Se descartan las comidas que el v1 tenía marcadas como borradas (`settings.delFood`).
- `muscle` (masa muscular) no tiene columna en v2: se guarda en `notes` («Masa muscular: 41,2 %»). Los valores fuera de rango se descartan.
- Recorridos de más de 15 000 puntos se reducen conservando inicio, fin y cortes de tramo. `distance_m` se mantiene tal como la midió el v1.
- Objetivos (`nutrition_goals`) y ajustes (`user_settings`) se sustituyen por los del archivo. El plan por comidas solo se crea si el usuario no tiene uno activo.

## Panel del profesional (H9, migración 0007)

- **Lista de clientes** (`/pro`): vínculos activos del profesional. El semáforo se calcula en `src/lib/logic/pro-dashboard.ts` solo con los bloques compartidos: cumplimiento del plan de comidas de la semana (frente al `adherence_target_pct` del cliente), entrenos de esta semana y la pasada, último registro y tendencia semanal de peso. Alertas: 4 días o más sin registrar, cumplimiento por debajo del objetivo las dos últimas semanas completas y bajada de peso de más del 1 % semanal (último peso de los últimos 14 días frente al último de entre 7 y 21 días antes, llevado a una semana).
- **Registro de accesos:** antes de leer un bloque (lista o pestaña de la ficha) se llama a `log_access(cliente, bloque)`; si falla, ese bloque no se muestra. Se espera a la navegación real (`navigation()` de `next/cache`) y las pestañas no se precargan, para que un prefetch no deje un acceso que no ha ocurrido.
- **Plantillas:** rutinas con `owner_id` = profesional, `client_id` nulo e `is_template = true`. `assign_routine_template(plantilla, clientes[])` (SECURITY INVOKER, una transacción) crea una copia por cliente con `source_routine_id` = plantilla y se salta a quien no tenga `can_assign_training`. Devuelve cuántas creó.
- **Rutinas asignadas:** el profesional edita y borra solo las que creó él (`can_edit_routine`). Al borrarlas, los entrenos del cliente se conservan (`routine_id` pasa a nulo).
- **Objetivos:** el profesional hace `update` (no `upsert`) de `nutrition_goals`, porque no tiene política de inserción. **Plan por comidas:** si el cliente ya tiene un plan activo, el profesional lo edita y `created_by` pasa a ser él (el cliente lo ve como «Plan de …»).
- **Mediciones en consulta:** `body_measurements` con `user_id` = cliente y `created_by` = profesional. El profesional solo edita o borra las suyas; el cliente puede editarlas y borrarlas todas.
- **Notas privadas** (`pro_notes`): solo su autor. **Comentarios:** el cliente los ve en *Hoy* (últimos 14 días) y en *Ajustes › Mis profesionales › (profesional)*, donde puede responder.

## Borrado de cuenta (H1, migración 0008)

*Ajustes › Borrar mi cuenta* llama a `POST /api/cuenta/borrar`, que verifica la sesión y borra el usuario de `auth.users` con la clave secreta. Casi todo se borra en cascada (`on delete cascade`).

Excepción (docs/06): lo que es del **profesional** no se borra. Antes de borrar el perfil, el trigger `profiles_archive_pro_records` (función `archive_pro_records_on_profile_delete`, SECURITY DEFINER):

1. Archiva las notas privadas de otros profesionales sobre el cliente (`pro_notes`: sin `client_id`, con `archived_at` y el nombre que tenía el cliente).
2. Copia en `pro_archived_measurements` las mediciones en consulta (`body_measurements` con `created_by` = un profesional distinto del cliente). Las que registró el propio cliente se borran.
3. Si un profesional usaba un ejercicio personalizado del cliente en sus rutinas o plantillas, le crea una copia propia y la enlaza, para no romperlas.

El profesional ve lo archivado en `/pro/archivo` (solo lectura, con descarga CSV) y puede eliminarlo cuando termine su plazo de conservación. Probado en `supabase/tests/rls_checks.sql`, sección 12.

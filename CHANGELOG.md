# CHANGELOG · Pulso

Lo hecho en cada entrega y tanda, de la más reciente a la más antigua.
Estado y pendientes: [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Tanda 7 · Meal prep semanal y rediseño de Metas — 07-12-2026
- **Meal prep** (botón en la cabecera de Comida, `/comida/meal-prep`): **lotes** con ingredientes de la base de alimentos y raciones, con kcal y macros por ración (editar, duplicar, borrar); **plan de la semana** (lunes a domingo × desayuno, comida, cena) con raciones de un lote o una comida suelta, raciones que quedan de cada lote, kcal y macros planificadas de cada día frente al objetivo y su rango aceptable, «Copiar semana anterior» y «Vaciar semana».
- **En el día a día:** cada toma con meal prep muestra lo planificado con **«Cumplí el meal prep»** (anota sus alimentos con un toque; cantidad ajustable antes) y **«Comí otra cosa»** (abre el añadido manual y la marca como no seguida). El cumplimiento se sigue calculando con lo anotado.
- **Resumen:** «Meal prep seguido: X de Y comidas planificadas» en el resumen semanal de Comida y en Hoy.
- **Profesional:** en *Ficha › Nutrición › Meal prep de la semana*, con permiso de asignar nutrición, crea lotes y propone tomas; el cliente las ve «Propuesto por …». Si el cliente ya respondió una toma, no la puede tocar. Ver si el cliente lo siguió exige el permiso de ver nutrición.
- **Metas rediseñada:** cabecera con año ‹ › y resumen en una línea con barra; lista compacta (icono por tipo, nombre corto, barra verde/naranja, «62 / 100 km», ✓), agrupada en «En curso» y «Cumplidas» (plegable); detalle con gráfico de evolución, ritmo necesario («te faltan 38 km: unos 3 km por semana»), historial y botones; «+ Nueva meta» fijo; estado vacío con tres ejemplos de un toque. La tarjeta de Hoy usa las mismas filas con las 3 metas más cerca de cumplirse.
- Migraciones **0016** (`prep_batches`, `prep_slots`) y **0017** (`prep_answers`: la respuesta del cliente en tabla propia, solo visible con permiso de ver nutrición) aplicadas en pulso-dev sin tocar datos existentes; `rls_checks.sql` ampliado (sección 18) y en verde. Tipos regenerados.
- Tests: Vitest con `meal-prep.test.ts` y `tanda7-metas.test.ts`; nuevo `e2e/tanda7.spec.ts` y e2e de Metas reescritos; lint, typecheck, build y Playwright en verde.

## Metas como pestaña propia y meta libre — 06-12-2026
- **Metas es la 6.ª pestaña** de la barra inferior (Hoy, Entrenar, Actividad, Comida, Cuerpo, Metas), con icono de diana. Sale de Ajustes; la tarjeta de progreso de Hoy se mantiene. El interruptor de avisos al cumplir una meta pasa al final de la pantalla Metas («Avisos»).
- **Ajustes:** «Objetivos diarios» pasa a llamarse **«Objetivos nutricionales»**, para no confundirlo con las metas.
- **Pantalla Metas:** metas del año con su progreso, botón **«+ Nueva meta»** grande, selector de año (años anteriores = archivo) y acceso a la revisión anual.
- **Nueva meta en dos pasos:** primero el tipo, con ejemplos: **Cuerpo** (bajar 2 kg, subir a 70 kg, cintura, pliegues), **Distancia** (correr 100 km, remar…), **Fuerza** (80 kg en press banca), **Constancia** (antes «Frecuencia»: entrenar X veces por semana, mes o año) y **Meta libre**. Ya no se ofrece la meta de «Nutrición» (las que existan se siguen viendo).
- **«Bajar 2 kg»:** en las metas de cuerpo se escribe «bajar 2 kg», «subir 1 kg» o el valor; Pulso calcula el objetivo con el peso actual (media de 7 días) y lo enseña antes de guardar.
- **Meta libre:** texto, fecha límite opcional, se marca a mano como cumplida (y se puede desmarcar), con progreso opcional por pasos (al completar el último se marca sola y se celebra). Se copia en la revisión anual. El profesional no la ve.
- Migración **0015** (`goals.kind = 'free'`, columnas `title`, `deadline`, `steps_done`; política de lectura del profesional sin metas libres) aplicada en pulso-dev sin tocar datos; `rls_checks.sql` ampliado (sección 17) y en verde. Tipos regenerados.
- Tests: 343 de Vitest (nuevo `metas-libres.test.ts`), e2e de Metas ampliados (pestañas, «bajar 2 kg», meta libre con pasos); lint, typecheck, build y Playwright (90) en verde; 0 usuarios de prueba al terminar.

## Tanda 6 · Metas anuales, notificaciones push y objetivo ajustado — 06-12-2026
- **Metas** (`/metas`, desde una tarjeta en Hoy y desde Ajustes): metas de un año de cinco tipos: **frecuencia** (gimnasio, una actividad o todo, por semana, mes o año), **distancia** (km en un deporte), **fuerza** (kg en un ejercicio, por peso máximo o 1RM estimado), **cuerpo** (peso con media de 7 días, cintura o Σ pliegues) y **nutrición** (% de semanas o meses con el plan cumplido). El progreso se calcula con los datos que ya existen: barra, valor actual, lo que falta, si vas a buen ritmo y, en las semanales o mensuales, cuántas semanas o meses la has cumplido.
- **Celebración** dentro de la app al cumplir una meta o un periodo, una sola vez, y **notificación push web** si el usuario la activa (*Ajustes › Metas*, apagada por defecto). Claves VAPID, suscripción por dispositivo, envío desde el servidor al guardar el registro que completa la meta, botón de prueba. El aviso no muestra valores de salud. Al cerrar sesión, el dispositivo deja de recibir los avisos de esa cuenta.
- **Revisión anual** (`/metas/revision`): metas del año (cumplidas o no y hasta dónde se llegó) y copiar las elegidas al año siguiente ajustando los valores. Los años pasados quedan archivados y se consultan desde `/metas`.
- **Panel del profesional:** nueva pestaña **Metas** en la ficha: las de entrenamiento con permiso de entrenamiento y las de nutrición y cuerpo con permiso de nutrición (lo exige la base de datos); el progreso usa solo los bloques compartidos y queda en el historial de accesos.
- **Comida · rango aceptable:** franja sombreada con el rango que cumple (según déficit, mantenimiento o superávit) en el gráfico del resumen, en la barra de calorías del día y en la de cada toma.
- **Objetivo ajustado de hoy** en Comida y en Hoy, junto al fijo: lo que queda del presupuesto de la semana y del mes repartido entre los días que faltan; se usa el más estricto, entre el mínimo seguro (75 % en déficit, 80 % en los demás) y el máximo del día, con aviso si no se puede compensar. Se reparte entre las tomas que faltan según el plan y se explica en «Ver plan». El cumplimiento sigue usando el objetivo fijo.
- Migración **0014** (`goals`, `goal_events`, `push_subscriptions` con RLS, `save_push_subscription` y `user_settings.goal_push`) aplicada en pulso-dev sin tocar datos existentes; `rls_checks.sql` ampliado (sección 16) y en verde. Tipos regenerados. Nueva dependencia `web-push`.
- Tests: 332 de Vitest (nuevos `tanda6-goals.test.ts` y `tanda6-nutrition.test.ts`), nuevo `e2e/tanda6.spec.ts`; lint, typecheck, build y Playwright (88) en verde; 0 usuarios de prueba al terminar.
- Limpieza: borradas las copias « 2» de la carpeta `.next` y de `e2e/.auth` (sesiones de prueba caducadas, se regeneran solas).

## Tanda 5 · Barras por toma, «Desde» en Cuerpo, sin comidas libres, Alimentos e importar recorridos — 06-12-2026
- **Barras por toma:** desayuno, comida y cena muestran las mismas barras que el total del día (kcal, proteína, hidratos y grasa, con los mismos colores) frente al objetivo de esa toma.
- **«Desde» en Cuerpo:** fecha de inicio de los gráficos, la tabla, las variaciones y el Excel, con accesos rápidos «Última medición del entrenador», «Último mes», «Últimos 3 meses» y «Todo». Tarjetas con la variación de peso, % graso, cintura y Σ pliegues desde esa fecha. Se recuerda la última elección en el dispositivo. También en el panel del profesional.
- **Sin comidas libres:** desaparece la marca «Libre» y la regla de libres por semana. Las marcas «Libre» de días pasados cuentan como no marcadas (cálculo automático); los datos no se borran. La importación del v1 ya no trae las marcas «libre».
- **Alimentos** (`/comida/alimentos`, desde la cabecera de Comida y desde Ajustes): lista con buscador, filtros por categoría y por origen, valores por 100 g; crear, editar y borrar los propios (al borrar avisa de cuántos registros lo usan y los conserva); «Duplicar y editar» para los base.
- **Importar recorrido** en Actividad: uno o varios archivos GPX o TCX desde Archivos del iPhone; Pulso lee fecha, duración, distancia, recorrido y desnivel en el propio teléfono, aplica los filtros de GPS de la grabación, muestra un resumen, evita duplicados (misma hora de inicio y duración parecida) y guarda con origen «archivo». Se ve con el mismo mapa.
- Migración **0013** (`activities.source` y `activities.elevation_gain_m`; las actividades existentes se clasifican sin borrar nada) aplicada en pulso-dev; `rls_checks.sql` ampliado (sección 15) y en verde. Tipos regenerados.
- Tests: 313 de Vitest (nuevo `tanda5.test.ts`), nuevo `e2e/tanda5.spec.ts`; lint, typecheck, build y Playwright en verde (0 usuarios de prueba al terminar).
- Limpieza: borradas las copias « 2» de `e2e/global-setup` y `global-teardown` (idénticas) y apartada una carpeta `src/app/(cliente)/informes/` que la sincronización del Escritorio había resucitado (la pestaña se eliminó en la tanda 4).

## Limpieza de usuarios de los tests — 29-11-2026
- **Borrados 15 usuarios** que habían dejado los tests de Entrenar en pulso-dev («Entrenar E2E», `e2e-…@example.com`), con todos sus datos (15 rutinas y 2 entrenos, en cascada). Solo emails `@example.com`; ningún otro usuario tocado. No tenían vínculos, notas ni invitaciones con otros usuarios.
- **Tests:** todos los usuarios de prueba son `test+…@example.com` y llevan la marca de su ejecución. Limpieza en tres capas: `afterEach` en cada spec (sin fallar si el usuario no llegó a crearse), `e2e/global-teardown.ts` al terminar (borra todos los de la ejecución aunque fallen tests) y `e2e/global-setup.ts` al empezar (borra los de ejecuciones cortadas hace más de 2 h). `deleteTestUser` se niega a borrar cualquier email que no sea `test+…@example.com`. Comprobado con un test que falla a propósito.
- **CLAUDE.md:** regla de borrar siempre los usuarios de prueba, también si el test falla.

## Usuarios de prueba reales en pulso-dev — 29-11-2026
- Revisadas la **tanda 4** y el **GPS**: todos los puntos pedidos ya estaban hechos y fusionados (PR #17 y #18); no faltaba nada.
- **CLAUDE.md:** nueva sección «Datos de prueba en pulso-dev». pulso-dev tiene usuarios de prueba reales: nunca `supabase db reset`, nunca borrar usuarios ni datos ajenos, tests solo con emails que empiezan por `test+` y borrados al terminar.
- **Tests:** los usuarios de Playwright se crean con `test+e2e-…@example.com` (helper `testEmail()`), y `deleteTestUser` se niega a borrar cualquier usuario cuyo email no empiece por `test+`. `rls_checks.sql` usa `test+…@test.local` (dentro de una transacción que se deshace).
- Docs: ROADMAP y arquitectura actualizados. Sin cambios de esquema (12 migraciones, todas aplicadas).

## GPS de vuelta en Actividad — 29-11-2026
- **La grabación con GPS vuelve a ser la opción principal** en Actividad («Empezar con GPS»); el registro manual queda como alternativa («Sin GPS»). Sustituye al punto «GPS oculto en la web» de la tanda 4 (se elimina `GPS_ON_WEB`).
- **Aviso antes de grabar:** «Mantén Pulso abierto y la pantalla encendida mientras grabas; si bloqueas el iPhone se pausa el GPS». Hay que pulsar «Empezar a grabar».
- **Huecos por bloqueo:** si el iPhone se bloquea o se sale de la pantalla de grabación más de 20 s, al volver aparece «GPS cortado durante X» y **no se suma la distancia de ese hueco** (el recorrido sigue en un tramo nuevo; el tiempo sí cuenta). También se detecta si Safari recarga la página tras el bloqueo. El servidor recalcula la distancia por tramos, así que tampoco la suma.
- **Pantalla encendida** (Wake Lock) durante toda la grabación, también en pausa.
- Tests: `detectGap` y `markGap` en Vitest; el test de GPS de Playwright vuelve a funcionar y simula un bloqueo de 21 s. Lint, typecheck y 296 tests en verde.

## Tanda 4 · Comida rápida, entreno sin cobertura, descargas y resumen semanal — 29-11-2026
- **Comida rápida:** el plan por comidas admite **opciones** con alimentos y cantidades (editor en Ajustes y en el panel del profesional); en Comida, un botón por opción la anota entera («Desayuno · Opción 2»). **Repetir lo de ayer** en cada toma. **Escáner de código de barras** con la cámara (ZXing, funciona en Safari de iPhone): busca primero en tus alimentos y si no en **Open Food Facts** (la consulta la hace el servidor) y precarga los valores por 100 g para revisarlos antes de guardar.
- **Cuerpo:** línea de **media de 7 días** sobre el peso diario; la variación a 7 y 30 días se calcula sobre esa media. La cabecera muestra también **cintura** y **suma de pliegues**.
- **Entreno sin cobertura:** Entrenar y la sesión se guardan en el teléfono y se abren sin red (empezar, anotar, descansos, terminar). Un entreno terminado sin red queda «Pendiente de sincronizar» y se sube solo al volver la conexión, sin duplicarse.
- **Semanas de descarga:** interruptor en Entrenar; esa semana la sugerencia de progresión no propone subir peso y el historial la marca.
- **Resumen semanal** en Hoy (destacado los lunes): entrenos, cumplimiento del plan, kcal medias, peso medio y cambio, cintura, y dos relaciones con mini gráfico (peso frente a cumplimiento; kcal consumidas frente a gastadas). El profesional lo ve en la nueva pestaña **Resumen** de la ficha, solo con los bloques compartidos (con registro de accesos).
- **GPS oculto en la web:** el registro manual es la opción principal; el GPS llegará con la app para iPhone (el código se conserva, `GPS_ON_WEB`).
- **Sin pestaña Informes:** la barra queda en 5 pestañas. El consolidado pasa a *Comida › Informes* («Comida, ejercicio y peso») y a *Entrenar › Informes* («Entrenamiento y proteína»); `/informes` redirige a Hoy.
- Migración **0012** (opciones del plan, código de barras, referencia de entreno del teléfono y tabla `deload_weeks` con RLS) aplicada en pulso-dev; `rls_checks.sql` ampliado (sección 14) y en verde. Lint, typecheck, 293 tests y build en verde.

## Revisión general y documentación — 29-11-2026
- Comprobado: 11 migraciones aplicadas en pulso-dev, `rls_checks.sql`, lint, typecheck, 270 tests y build en verde.
- Borradas las ramas ya fusionadas en local y en GitHub.
- Documentación al día (README, CLAUDE.md, docs/01–07, guía) y nuevos `docs/ROADMAP.md`, `docs/PRUEBAS.md` y este archivo.

## Tanda 3 · Cuerpo en tabla, Excel e informes — 29-11-2026 (PR #15)
- **Cuerpo:** histórico en tabla por registro o por mes, fecha fija al desplazar, diferencias en color, tocar una fila abre el registro. Gráficos con valor al tocar, tendencia y comparación de dos medidas.
- **Excel:** «Descargar en Excel» en Cuerpo y en todos los informes, generado en el dispositivo (SheetJS); en el móvil abre la hoja de compartir.
- **Informes por sección:** pestaña interna «Informes» en Entrenar, Comida, Cuerpo y Actividad.
- **Consolidado** en Informes: balance energético, peso frente a balance y cumplimiento, volumen frente a proteína y resumen en frases.
- Sin cambios de esquema ni de permisos.

## Tanda 2 · Tipo de objetivo y Actividad — 29-11-2026 (PR #14)
- **Tipo de objetivo** nutricional: déficit, mantenimiento (por defecto) o superávit, con márgenes de cumplimiento propios (migración 0011). Selector en Ajustes y en el panel profesional, etiqueta en Comida y explicación en «Ver plan».
- **Actividad rediseñada:** tarjeta «Nueva actividad», historial en lista como Entrenar, cifras comunes y mapa con los colores de la app en claro y oscuro.

## Correcciones · MFA, velocidad y alimentos — 29-11-2026 (PR #13)
- Alta de la app de autenticación (MFA) en el servidor, con nombre único, reintento y errores concretos.
- **Velocidad:** región `dub1`, pestañas precargadas y en caché privada, guardado optimista en Comida, entreno sin esperas, esqueletos de carga. Cambio de pestaña de ~310 ms a ~15 ms.
- **Alimentos:** categorías, filtro en el buscador y 50 alimentos base comunes en España (USDA) (migraciones 0009 y 0010).

## Entrega 8A · Preparar el lanzamiento — 28-11-2026 (PR #12)
- **PWA:** iconos, pantallas de arranque del iPhone, service worker (solo estáticos y página sin conexión) e instrucciones de instalación.
- **Legal:** privacidad, condiciones, contrato de encargo y cookies en borrador; aviso de bienestar; aceptación de condiciones en el registro.
- **Cabeceras de seguridad** (CSP, X-Frame-Options, Referrer-Policy, Permissions-Policy, HSTS).
- **Borrado de cuenta** que conserva bloqueadas las notas y mediciones del profesional; `/pro/archivo` (migración 0008).
- Confirmación de email y recuperar contraseña listas tras interruptores (apagados).

## Entrega 7 · Panel del profesional — 28-11-2026 (PR #11)
- Lista de clientes con semáforo y alertas; ficha por permisos con registro de accesos.
- Plantillas de rutinas y asignación a varios clientes; objetivos y plan por comidas; mediciones en consulta; notas privadas y comentarios (migración 0007).

## Entrega 6 · Modo profesional y vinculación — 28-11-2026 (PR #10)
- Activar modo profesional con contrato de encargo y MFA obligatoria.
- Códigos de invitación; *Mis profesionales* con permisos apagados por defecto, terminar vínculo, accesos a mis datos e historial de consentimiento (migración 0006).

## Entrega 5 · Importar desde Pulso v1 — 28-11-2026 (PR #9)
- Subir la copia JSON del v1, ver un resumen e importar por lotes sin duplicar (migración 0005).

## Entrega 4 · Cuerpo, Actividad, Hoy, Calendario e Informes — 28-11-2026 (PR #8)
- **Cuerpo:** peso, medidas, 8 pliegues ISAK, evolución y avisos de seguimiento.
- **Actividad:** 8 deportes, GPS en primer plano con pausas, mapa, registro manual.
- **Hoy:** kcal y macros, semana, plan, calendario con detalle del día.
- **Informes** semanales y mensuales (luego rehechos en la tanda 3). Campana y descanso en Ajustes.

## Entrega 3 · Comida y adherencia — 28-11-2026 (PR #7)
- Lógica de nutrición del v1 con tests: objetivo por toma, veredictos, compensación, comidas libres, resumen por periodo y kcal restantes.
- Tres tomas (desayuno, comida y cena), **sin merienda**: los registros antiguos de merienda se muestran aparte.
- Pestaña Comida, buscador de alimentos, alimentos propios, objetivos y plan por comidas en Ajustes.

## Entrega 2 · Entrenar — 28-11-2026 (PR #6)
- Lógica de entrenamiento del v1 con tests (progresión por RPE, volumen, 1RM, descansos).
- Rutinas, editor, selector de ejercicios, sesión con descanso y campana, historial y entrenos pasados.

## Entrega 1 · Cuentas y perfil — 28-11-2026 (PR #3, #4, #5)
- Registro e inicio de sesión, casilla de mayor de 18 años, ajustes con nombre, cerrar sesión y borrar cuenta (migración 0004).
- Acceso simplificado para el piloto: registro directo a Hoy, sin confirmación de email ni recuperar contraseña visibles.
- CLAUDE.md: trabajo autónomo y fusión directa en `main`.

## Entrega 0 · Esqueleto — 28-11-2026 (PR #1, #2)
- Paquete inicial: documentación, migraciones 0001–0003 y Pulso v1 de referencia.
- Next.js 16, TypeScript estricto, Tailwind, shadcn/ui, clientes de Supabase, `src/proxy.ts`, barra de pestañas, Vitest y Playwright.

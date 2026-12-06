# 05 · Lógica de negocio

> Actualizado el 06-12-2026. Todas las reglas del Pulso v1 están **portadas** a funciones puras en `src/lib/logic/` con tests de Vitest (367 en total). Las añadidas o cambiadas después del v1 (tipo de objetivo, informes por sección, consolidado, tabla de Cuerpo, tandas 4 a 7) están marcadas con su tanda.

Las reglas de origen están en `legacy/pulso-v1.html` y Fernando las ha validado usándolas. Si una regla parece mejorable, propónla antes de cambiarla y actualiza este documento.

Convenciones: la semana empieza en **lunes**; zona horaria `Europe/Madrid`.

## Entrenamiento

### Sesión
- Al empezar una rutina, cada ejercicio trae sus series con la referencia de la última vez ("Anterior": kg × reps @RPE).
- Al marcar una serie como hecha, si kg o reps están vacíos se rellenan con los de la sesión anterior (o con el mínimo del rango objetivo).
- **Descanso automático:** al marcar una serie arranca el temporizador con el descanso de ese ejercicio. Si el ejercicio es "sin descanso" (0 s) y forma superserie con el siguiente, se muestra "Superserie: sin descanso, pasa a {siguiente}".
- Opciones de descanso: 0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300 s. Cambiar el descanso durante la sesión lo guarda en la rutina.
- Al terminar el descanso suena una campana (Web Audio; desbloquear el audio en el primer toque; `navigator.audioSession.type = 'playback'` donde exista) y la barra pasa a verde "¡Siguiente serie!".
- Pantalla encendida durante el entreno con Wake Lock.
- Entrenos pasados: mismo flujo con fecha, hora y duración manuales y sin temporizador.

### Progresión sugerida por RPE (`suggest`)
Con las series de la última sesión del ejercicio y el rango objetivo `lo-hi`:
1. Sin RPE registrado → "Última vez: X kg. Anota el RPE para recibir la sugerencia".
2. RPE medio ≥ 9,5 y alguna serie por debajo de `lo` → "Baja un poco la carga".
3. RPE medio > 8 o más de una serie por debajo de `lo` → "Repite X kg hasta consolidarla".
4. RPE medio < 7 → "Sube la carga".
5. Todas las series ≥ `hi` → "Llegaste al tope del rango: sube peso".
6. En otro caso → "Mantén X kg y suma repeticiones hasta llegar a `hi`".

**Semana de descarga (tanda 4, `deload_weeks`):** el cliente marca la semana actual en Entrenar. Esa semana la sugerencia **nunca propone subir**: si la última vez hubo fallo real (RPE medio ≥ 9,5 y alguna serie por debajo de `lo`) dice "baja la carga"; en otro caso, "Semana de descarga: no subas peso. Mantén o baja de X kg y deja 2–3 repeticiones en reserva". Un entreno pasado usa la semana de su fecha. El historial marca con «Descarga» los entrenos de esas semanas.

### Sin cobertura (tanda 4)
- Entrenar y la sesión se guardan en el teléfono (caché `pulso-entreno` del service worker) al abrir la app, como mucho cada 10 min; el service worker solo los usa si la red falla o tarda más de 8 s.
- Al terminar sin red, el entreno queda en el teléfono «Pendiente de sincronizar» y se sube solo al abrir la app, al volver la conexión, al volver a la pantalla y cada minuto. Si el servidor lo rechaza, se queda guardado y se avisa.

### Métricas
- Volumen = Σ kg × reps.
- 1RM estimado (Epley) = kg × (1 + reps / 30), máximo por sesión. Si todas las series son con peso corporal (kg = 0), se grafica el máximo de repeticiones.

## Actividades
- Kcal estimadas = MET × peso corporal (último registro o 75 kg) × horas. MET: correr 9,8 · remo 7 · bici 7,5 · caminar 3,8 · vela 3 · pádel 6 · natación 7 · otro 5. Gimnasio: MET 5.
- Ritmo: correr y caminar en min/km; remo en min/500 m; natación en min/100 m; bici, vela y otros en km/h.
- GPS: descartar lecturas con precisión > 40 m, desplazamientos < 4 m y velocidades > 25 m/s. Al reanudar tras una pausa se empieza un segmento nuevo (no se suma la distancia del hueco).
- **Huecos por bloqueo (nuevo, `detectGap` / `markGap`):** si, grabando sin pausa, la página no ha estado visible y en marcha durante más de 20 s (iPhone bloqueado, otra app o recarga de Safari), el siguiente punto empieza un segmento nuevo y **no se suma la distancia entre el último punto antes del hueco y el primero después**. El tiempo sigue contando. Se avisa al usuario («GPS cortado durante X»).
- **Importar recorrido (tanda 5, `track-import.ts`):** el usuario elige uno o varios archivos GPX o TCX y el deporte (se propone el que indique el archivo: `<type>` en GPX, `Sport` en TCX). El archivo se lee en el dispositivo:
  - Puntos con hora de cada tramo (`<trkseg>` en GPX, `<Track>` en TCX); sin horas no se puede importar.
  - Mismos filtros que la grabación propia (`applyFix`): desplazamientos < 4 m y velocidades > 25 m/s se descartan (los archivos no traen precisión: se toman como buenos). Cada tramo nuevo no suma la distancia del hueco.
  - Duración = suma de la duración de cada tramo (los huecos entre tramos no cuentan, como las pausas). Menos de 10 s: no se importa.
  - **Desnivel positivo** con histéresis de 3 m (se ignoran subidas y bajadas menores, que son ruido).
  - Máximo 15 000 puntos (se reduce conservando inicios de tramo y final).
  - **Duplicados** (`isDuplicateActivity`): misma hora de inicio (±1 min) y duración parecida (±10 % o ±1 min, lo mayor). Se avisan en el resumen y no se importan; el servidor lo vuelve a comprobar al guardar.
  - Se guarda con origen `file` y se ve con el mismo mapa que las grabadas.
- Recorrido dibujado como polilínea proyectada (equirectangular con corrección por coseno de la latitud). En v2 puede usarse un mapa (MapLibre + teselas con atribución) porque ya no hay restricciones de iframe.

## Nutrición y adherencia

Hay **tres tomas**: desayuno, comida y cena. ~~Merienda~~: eliminada; los registros antiguos de merienda (importados del v1) suman kcal en el día pero no se evalúan como toma. Los alimentos tienen **categoría** (proteínas, carbohidratos y legumbres, vegetales, frutas, lácteos, grasas, otros) para filtrar el buscador; no afecta a los cálculos.

### Objetivo de cada toma (`mealTarget`)
- Si el usuario (o su profesional) tiene un plan por comidas activo, se usan sus valores.
- Si no: reparto del objetivo diario 20 % desayuno · 40 % comida · 40 % cena; mínimo de proteína = 70 % de la proteína de la toma.

### Tipo de objetivo (tanda 2; `nutrition_goals.goal_type`, `KCAL_RANGES`)
El objetivo diario tiene un tipo: **Mantenimiento** (por defecto), **Déficit** o **Superávit**. Lo cambia el cliente en Ajustes o el profesional con permiso `assign_nutrition`. El tipo fija los márgenes de kcal (fracción del objetivo) dentro de los que una toma o el día cumplen:

| Tipo | Toma cumple | Día cumple | Por debajo del mínimo |
|---|---|---|---|
| Mantenimiento | 70 %–115 % | 80 %–110 % | "Te quedaste corto" / "X kcal por debajo" |
| Déficit | 60 %–105 % | 75 %–105 % | "Demasiado por debajo del objetivo: comer muy poco frena la recuperación" |
| Superávit | 95 %–120 % | 95 %–120 % | "Te quedaste corto" / "X kcal por debajo" (quedarse corto no cumple) |

En todos los tipos la proteína mínima sigue siendo obligatoria y la compensación entre tomas del mismo día se mantiene. Sin tipo (datos antiguos) se evalúa como mantenimiento. La regla se explica al usuario en «Ver plan» (`goalRuleText`).

### Evaluación automática de una toma (`mealRaw`)
Con las kcal y la proteína anotadas en la toma (márgenes según el tipo; entre paréntesis, mantenimiento):
- kcal > máximo (115 %) del objetivo → **no cumple** ("Te pasaste X kcal").
- proteína < mínimo → **no cumple** ("Falta proteína").
- kcal < mínimo (70 %) del objetivo → **no cumple** ("Te quedaste corto"; en déficit, "Demasiado por debajo del objetivo…").
- En otro caso → **cumple**.
- La marca manual (`ok`, `no`, `fast`) manda sobre el cálculo.
- ~~Marca «Libre» (`free`)~~: **eliminada en la tanda 5.** Las marcas «Libre» guardadas en días pasados cuentan como **no marcadas** (`toMark`): se aplica el cálculo automático (y si la toma no tiene alimentos, queda sin estado y el día, en curso).

### Objetivo diario y compensación (`dayEval`)
- El día está **completo** cuando las tres tomas tienen alimentos o marca manual. Si no, está "en curso".
- kcal > máximo del día (110 % en mantenimiento) → fuera.
- kcal < mínimo del día (80 % en mantenimiento) → fuera, salvo que haya algún ayuno.
- proteína < 85 % del objetivo → fuera.
- En otro caso → dentro.
- **Compensación:** si el día está dentro, toda toma que no cumplía por sí sola (sin marca manual) pasa a **compensada** y cuenta como cumplida.

### Cumplimiento de un periodo (`adhStats`)
- Cumplidas = `ok` + `fast` + compensadas.
- Total = tomas con estado (`ok`, `no`, `fast`, compensada).
- ~~Libres hasta `free_meals_per_week` × semanas~~: eliminado en la tanda 5 (la columna se conserva, sin uso).
- % = cumplidas / total. Objetivo por defecto 80 % (`adherence_target_pct`).

### Resumen por periodo (`periodSum`) — semana, mes, año
- % de comidas cumplidas (arriba).
- % de días en objetivo = días dentro / (días dentro + días fuera). Los días incompletos no cuentan.
- Balance de kcal = Σ (kcal del día − objetivo) solo en días completos.
- Media diaria de kcal y macros de los días con registros.
- Gráfico: kcal por día (semana, mes) o media mensual (año) con línea del objetivo y colores dentro / fuera / incompleto.
- **Semana actual:** kcal que quedan para cerrar la semana en objetivo = objetivo × (días completos pasados + días restantes) − kcal de días completos − kcal de hoy si aún no está completo; dividido entre los días restantes (hoy incluido si no está completo). Si la media resultante < mínimo diario del tipo de objetivo (80 % en mantenimiento), avisar "compensa poco a poco". En el gráfico del año, un mes está fuera si su media supera el máximo diario del tipo.

### Rango aceptable (tanda 6, `kcalBand`)
- El rango con el que cumple el día o una toma es el de `KCAL_RANGES` según el tipo de objetivo (tabla de arriba): p. ej. con 2000 kcal en mantenimiento, el día cumple entre 1600 y 2200; un desayuno de 400 kcal, entre 280 y 460.
- Se dibuja como **franja sombreada** en el gráfico del resumen (junto a la línea del objetivo), en la barra de calorías del total del día y en la de cada toma (con el rango de esa toma). La barra marca el objetivo con una línea y se pone roja si pasa del máximo.

### Objetivo ajustado de hoy (tanda 6, `adjustedTarget` y `adjustedMeals`)
Es una **guía para compensar**; el cumplimiento del día y de cada toma se sigue evaluando con el objetivo fijo. Solo se calcula para hoy.
1. **Semana** (lunes a domingo) y **mes**: para cada periodo, balance = Σ (objetivo − kcal) de los **días pasados completos** del periodo (los incompletos o sin registros se toman como «en objetivo» y no cuentan). Objetivo del periodo para hoy = objetivo + balance ÷ días que faltan (hoy incluido).
2. Se usa **el más restrictivo** (el menor) de los dos.
3. Límites: nunca por debajo del **mínimo seguro** (75 % del objetivo en déficit, 80 % en mantenimiento y superávit) ni por encima del **máximo del día** del tipo de objetivo (105 % déficit, 110 % mantenimiento, 120 % superávit).
4. Si hace falta salir de los límites, aviso: «Esta semana no llegas al objetivo sin bajar del mínimo; repártelo en la siguiente» (o «Este mes… en el siguiente»); si falta mucho, «Esta semana no recuperas lo que falta sin pasar del máximo del día; repártelo en la siguiente».
5. **Reparto entre tomas:** lo que queda hoy (objetivo ajustado − kcal ya comidas) se reparte entre las tomas sin alimentos ni marca en la misma proporción que sus objetivos (plan o 20/40/40). Solo kcal.
6. Se muestra en Comida (junto al total del día, en cada toma que falta y explicado en «Ver plan») y en Hoy, junto al objetivo fijo.

## Meal prep semanal (tanda 7, `meal-prep.ts`)
- **Lote:** nombre, ingredientes de la base de alimentos con sus gramos (del lote entero, máx. 30) y raciones (1–50). Por ración = total del lote ÷ raciones (`perServing`). Se edita, duplica («… (copia)») y borra; al borrarlo, lo ya planificado se conserva con sus alimentos.
- **Plan de la semana** (lunes a domingo × desayuno, comida, cena): en cada toma, una cosa: raciones de un lote (½, 1, 1½, 2; los gramos de cada ingrediente = gramos del lote × raciones ÷ raciones del lote, `batchPortion`) o una comida suelta (alimentos con gramos).
- **Raciones que quedan** (`remainingServings`) = raciones del lote − raciones asignadas en **todas** las semanas. Si es negativo se avisa («faltan N»), no se bloquea.
- **Cada día:** kcal y macros planificadas frente al objetivo diario y su **rango aceptable** del tipo de objetivo (`kcalBand` del día, `plannedDay`): dentro, por debajo o por encima.
- **Copiar semana anterior** (`copyWeek`): las tomas de la semana anterior, 7 días después, solo donde esta semana no hay nada. **Vaciar semana:** quita lo no respondido.
- **Editar un lote** actualiza las tomas de hoy en adelante que lo usan y no se han respondido.
- **En Comida:** «Cumplí el meal prep» anota los alimentos de esa toma como registros normales (con la cantidad ajustable antes: gramos de cada alimento, en proporción, `withGrams`) y la marca **seguida**; «Comí otra cosa» abre el añadido manual y la marca **no seguida**. «Deshacer» quita la marca, no lo anotado. El cumplimiento de la toma y del día se calcula **igual que siempre**, con lo anotado (el meal prep no cuenta como marca manual).
- **«Meal prep seguido: X de Y comidas planificadas»** (`prepAdherence`), en el resumen semanal de Comida y en Hoy: Y = tomas planificadas de días ya pasados + las de hoy ya respondidas (las de hoy sin responder y las futuras no cuentan; una toma pasada sin responder cuenta como no seguida); X = las seguidas.
- **Profesional** con permiso de asignar nutrición: crea lotes y planifica tomas, que el cliente ve como «Propuesto por …». No puede cambiar ni quitar lo que el cliente ya respondió, ni sus lotes. Solo ve si se siguió con el permiso de ver nutrición. Si el cliente cambia una toma propuesta, pasa a ser suya y se borra su respuesta.

## Metas anuales (tanda 6, `goals.ts`)
Cada meta pertenece a un **año** y tiene tipo, valor objetivo y periodo. El progreso se calcula siempre con los datos existentes (nada se guarda):

| Tipo | Qué cuenta | Periodo |
|---|---|---|
| Constancia (`frequency`) | Sesiones: entrenos de gimnasio, actividades de un deporte o todo (entrenos + actividades) | Semana, mes o año |
| Distancia | km de las actividades de un deporte | Semana, mes o año |
| Fuerza | Mejor marca del año en un ejercicio: **peso máximo** levantado (kg > 0, reps ≥ 1) o **1RM estimado** (Epley). Si el ejercicio tiene id, por id; si no, por nombre | Año |
| Cuerpo | Peso (**media de 7 días**), cintura o Σ pliegues: el último valor. Sube o baja según el valor de partida (`baseline`, guardado al crearla; si no había, el primero del año) | Año |
| Nutrición (ya no se crea) | % de semanas o meses **cerrados** con el plan cumplido (% de comidas cumplidas ≥ objetivo de adherencia de Ajustes; sin registros = no cumplido). Desde que Metas es una pestaña propia, las metas no se mezclan con los objetivos nutricionales: este tipo ya no se ofrece al crear, pero las antiguas se siguen viendo y contando | Semanas o meses |
| Meta libre (`free`) | Un texto del usuario («Correr una maratón») con fecha límite opcional (del mismo año). Se marca **a mano** como cumplida. Progreso opcional **por pasos** (2–100, `target` = pasos, `steps_done` = hechos): al completar el último paso se marca sola como cumplida; se puede desmarcar. Sin ritmo («¿vas bien?»): solo los días que quedan hasta la fecha límite | Año |

- **Pantalla Metas** (pestaña propia de la barra inferior): metas del año actual con su progreso, botón «Nueva meta», selector de año (años con metas = archivo), revisión anual y el interruptor de avisos. Al crear una meta, primero se elige el tipo con ejemplos (Cuerpo, Distancia, Fuerza, Constancia, Meta libre) y después los detalles.
- **«Bajar 2 kg»** (`parseBodyTarget`, `resolveBodyTarget`): en las metas de cuerpo se escribe lo que se quiere conseguir: «bajar 2 kg», «perder 1,5», «subir 3 kg», «-2», «+1» (cambio) o «75», «llegar a 75» (valor). Con un cambio, el objetivo = valor actual + cambio, redondeado a 0,1; el valor actual del peso es la **media de 7 días** del último día con peso (cintura y pliegues: el último registro). Lo calcula el servidor con el mismo valor que guarda como partida (`baseline`). Si no hay ningún registro, pide escribir el valor. El título lo dice así: «Peso: bajar 2 kg, hasta 78,3 kg (media de 7 días)».
- **Semanas del año:** las que empiezan (lunes) dentro del año. Las semanas o meses cuentan desde el periodo en que se creó la meta (o desde el 1 de enero si se creó antes, p. ej. al copiarla).
- **Barra y lo que falta:** valor actual ÷ objetivo (cuerpo: avance desde el valor de partida). En metas semanales o mensuales, la barra es la del periodo en curso y se muestra «Cumplida N de M semanas (X %)» y una tira con los últimos periodos.
- **Ritmo («¿vas a buen ritmo?»):** parte del año transcurrida desde que cuenta la meta = *t*. Acumuladas (frecuencia o distancia en el año): actual ≥ objetivo × *t*; se muestra la proyección a fin de año (actual ÷ *t*). Fuerza y cuerpo: actual frente a partida + (objetivo − partida) × *t*. Semanales o mensuales: % de periodos cumplidos ≥ 80 %. Nutrición: % ≥ objetivo.
- **Cumplida en el año:** acumuladas, fuerza y cuerpo al llegar al objetivo (cuerpo: si en algún momento del año se llegó); semanales o mensuales, al cumplir el **80 %** de sus semanas o meses (`PERIODIC_YEAR_SHARE`); nutrición, al terminar el año con el % pedido.
- **Celebración y aviso** (`celebratableKeys`): al guardar un entreno, una actividad, una medida o una comida se comprueban las metas de ese tipo. Se celebran solo la meta del año (si aún no lo estaba), el periodo en curso y, en nutrición, el último periodo cerrado; nunca de golpe periodos antiguos. Cada una se apunta una sola vez (`goal_events`), se celebra en la app al cambiar de pantalla y, si el usuario activó los avisos, llega una notificación con texto genérico («Has cumplido tu meta de esta semana»), sin valores de salud.
- **Revisión anual:** resumen de un año (cumplidas, hasta dónde se llegó) y copiar las elegidas al año siguiente con el valor ajustado (la de fuerza o cuerpo toma un nuevo valor de partida). Las de años pasados quedan archivadas (solo lectura). En enero, Hoy y Metas invitan a revisar el año anterior.
- **Profesional:** ve las metas de entrenamiento (constancia, distancia, fuerza) con permiso de entrenamiento y las de nutrición y cuerpo con permiso de nutrición; el progreso solo usa los bloques que el cliente comparte. **Las metas libres no las ve nunca** (texto libre que puede decir cualquier cosa). Revisión anual de una meta libre: se copia con el mismo texto y pasos (a cero) y la fecha límite al mismo día del año siguiente.

- **Diseño de la pantalla (tanda 7):** cabecera con el año (‹ ›) y `goalsSummaryText` («3 de 8 metas cumplidas · 2 van a buen ritmo»; la segunda parte solo si no es 0) con una barra global = media de las fracciones (cumplida = 1). Una fila por meta con `goalShortTitle` («Correr 100 km», «Entrenar 3 veces por semana», «Press banca 80 kg», «Bajar 2 kg»; las anuales sin «en el año» porque el año ya está arriba) y `goalValueText` («62 / 100 km»; cuerpo con partida: lo bajado o subido sobre el cambio previsto, «0,6 / 2 kg»; sin datos «— / X»). Estado (`goalStatus`): cumplida (✓), a buen ritmo (verde), por detrás (naranja) o sin saber (gris). Agrupadas en «En curso» y «Cumplidas» (plegable).
- **Detalle:** `requiredPace`: lo que falta repartido entre las semanas que quedan («Te faltan 38 km: unos 3 km por semana»; constancia en sesiones por semana o, si sale menos de 1, al mes; fuerza por mes si quedan más de 31 días; cuerpo por semana si quedan más de 14, y en peso nunca más de 1 kg por semana); semanales o mensuales, lo que falta en el periodo en curso. Gráfico de evolución (`goalSeries`): acumulado por semana con la línea del ritmo necesario (anuales), barras por periodo (semanales o mensuales, últimas 26), mejor marca por sesión (fuerza) o la medida (cuerpo; peso con media de 7 días).
- **Hoy:** las 3 metas no cumplidas más cerca de cumplirse (`closestGoals`, mayor fracción).
- **Ejemplos con un toque** (pantalla vacía): «Bajar 2 kg» (cuerpo, necesita un peso registrado), «Correr 100 km este año» y «Entrenar 3 veces por semana», con las mismas reglas que el formulario.

## Cuerpo
- Recordatorios independientes para peso y medidas: semanal (toca si el último registro es anterior al lunes de esta semana) o mensual (anterior al día 1 del mes).
- Variación de peso a 7 y 30 días; gráfico por registro, por semanas o por meses (media del periodo).
- **«Desde» (tanda 5, `body-since.ts`):** fecha de inicio de los gráficos, la tabla, las variaciones y el Excel (en Registro y en Informes; también en el panel del profesional). Accesos rápidos: **Última medición del entrenador** (la última registrada por un profesional; desactivado si no hay), **Último mes** y **Últimos 3 meses** (mismo día del mes, ajustado a fin de mes) y **Todo**; o una fecha a mano. Las variaciones (peso, % graso, cintura, Σ pliegues, cada medida y pliegue, y las diferencias de la tabla) se calculan desde el primer registro del rango. Con fecha, «Cada registro» muestra todos los del rango (sin fecha, los 40 últimos, como antes) y «Por semanas/meses» va desde el periodo que contiene la fecha. La media de 7 días del primer día usa también los días anteriores. La cabecera (peso, media de 7 días y su variación a 7 y 30 días) no cambia. La elección se recuerda en el dispositivo (`localStorage`, solo la preferencia).
- Pliegues ISAK: 8 sitios; se guarda el sumatorio. (Pendiente, fase 2: % graso por fórmulas a elegir por el profesional y somatotipo.)
- Gráficos (tanda 3): valor al tocar, línea de tendencia y comparación de dos medidas en dos gráficos sincronizados.
- **Media de 7 días (tanda 4, `weightTrend`):** peso de cada día = media de sus registros; media de 7 días en un día = media de los pesos diarios de ese día y los 6 anteriores. En «Evolución › Peso › Cada registro» se dibuja como línea sobre los puntos. La variación a 7 y 30 días de la cabecera compara la media del último día con peso con la media de 7 y 30 días antes (sustituye a la comparación de pesos sueltos del v1). La cabecera muestra además la última cintura y la última suma de pliegues con su cambio frente a la medida anterior.

## Calendario
Cada día muestra un punto azul si hubo gimnasio y uno turquesa si hubo otra actividad. Tocar un día lista lo hecho y permite añadir un entreno o actividad con esa fecha.

## Comida por tomas y alimentos (tanda 5)
- Cada toma muestra las **mismas barras que el total del día** (kcal, proteína, hidratos y grasa, con los mismos colores) frente al objetivo de esa toma (`mealTarget`).
- **Alimentos** (`/comida/alimentos`, desde la cabecera de Comida y desde Ajustes): base y propios con valores por 100 g, buscador y filtros por categoría y por origen (todos, míos, base). Los propios se crean, editan (con opción de recalcular los registros que los usan) y borran; al borrar se avisa de cuántos registros lo usan y esos registros se conservan (`food_id` pasa a nulo). Los base no se editan: «Duplicar y editar» crea una copia propia.

## Comida rápida (tanda 4)
- **Opciones del plan** (`meal-options.ts`): hasta 8 por toma y 15 alimentos por opción. Botón «+ Opción N · X kcal» en cada toma; nombre por defecto «Desayuno · Opción 2». Anotar una opción añade cada alimento como entrada normal (cuenta para veredictos y compensación como cualquier otra).
- **Repetir lo de ayer:** copia lo anotado en esa toma el día anterior (botón solo si hay algo).
- **Escáner** (`parseOffProduct`): primero tus alimentos con ese código; si no, Open Food Facts. Kcal por 100 g (`energy-kcal_100g`, o kJ ÷ 4,184); nombre en español si existe, con la marca; ración = `serving_quantity`. Se descartan productos sin kcal o con más de 950 kcal/100 g. Se revisa y se guarda como alimento propio con su código.

## Resumen semanal (tanda 4, `weekly-summary.ts`)
- Semana anterior (lunes a domingo), visible toda la semana en Hoy y **arriba y marcada «Nuevo» los lunes**. Frases: entrenos y actividades (con duración), % de comidas cumplidas frente al objetivo, kcal medias frente al objetivo, peso medio (media de 7 días el domingo, solo si se pesó esa semana) y su cambio, última cintura y su cambio.
- **Peso frente a cumplimiento** (últimas 8 semanas): cambio semanal del peso medio separando semanas con cumplimiento ≥ objetivo y el resto; mini gráfico de peso y barras de cumplimiento sincronizados.
- **Kcal consumidas frente a gastadas:** media diaria consumida y gasto del ejercicio (MET, ÷ 7) de la semana pasada y de las 8; barras agrupadas. Se avisa de que el gasto no incluye el reposo y de que son relaciones, no causa.
- Profesional: misma tarjeta en tercera persona en *Ficha › Resumen*, calculada solo con los bloques compartidos (y registrados en `access_logs`).

## Informes (tanda 3)

Cada sección tiene su pestaña interna «Informes», por semana o mes (últimos 12 periodos), con resumen del periodo actual y Excel:

- **Entrenar** (`/entrenar/informes`): sesiones y volumen por periodo, progreso por ejercicio (1RM estimado y peso máximo) y frecuencia por grupo muscular (una sesión cuenta una vez por grupo).
- **Comida** (`/comida/informes`): cumplimiento del plan (% de comidas), días en objetivo (solo días completos), kcal media diaria y macros frente al objetivo, balance.
- **Cuerpo** (`/cuerpo/informes`): evolución de peso, medidas y pliegues; tabla (ver abajo).
- **Actividad** (`/actividad/informes`): por deporte (los que más sesiones tienen y el resto en «Otros»): sesiones, horas, km y kcal estimadas.

~~Informes único semanal/mensual de H6~~: sustituido en la tanda 3 por los informes de cada sección más el consolidado.

~~La pestaña Informes~~ (eliminada en la tanda 4: la barra quedó en 5 pestañas, 6 desde que Metas tiene la suya y `/informes` redirige a Hoy). Su **consolidado** (`src/lib/logic/consolidated.ts`) está ahora en *Comida › Informes* (frases, balance energético, peso y balance acumulado, hoja de Excel «Con ejercicio y peso») y *Entrenar › Informes* (volumen frente a proteína):

- **Balance energético** (media diaria): kcal consumidas (días con comidas) frente a kcal quemadas con ejercicio (MET × peso × horas, gimnasio MET 5) repartidas entre los días transcurridos del periodo, y su diferencia. No incluye el gasto en reposo: sirve para comparar periodos, no como balance real (se explica en pantalla).
- **Balance acumulado**: suma de los balances frente al objetivo (`periodSum`, solo días completos).
- **Frases**: cambio medio del peso medio frente al periodo anterior, separando periodos con cumplimiento ≥ objetivo (80 %) y el resto; periodos con balance negativo y positivo; volumen medio en periodos con proteína media ≥ objetivo y el resto; kcal medias quemadas con ejercicio; balance acumulado y peso del primer al último periodo. Solo se muestra una comparación si hay datos en los dos grupos. Se avisa de que son relaciones, no causa.
- **Cuerpo · tabla**: una fila por registro o por mes (media), columnas peso, % graso, perímetros, 8 pliegues y sumatorio (si no está guardado se calcula). La diferencia compara con la fila anterior que tenga esa medida. En peso, % graso, cintura, cadera y pliegues, bajar se pinta en verde y subir en rojo; en pecho, brazo y muslo, en gris.
- **Excel**: el .xlsx se genera en el dispositivo (SheetJS); en móvil se abre la hoja de compartir y en ordenador se descarga.

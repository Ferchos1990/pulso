# 05 · Lógica de negocio

> Actualizado el 29-11-2026. Todas las reglas del Pulso v1 están **portadas** a funciones puras en `src/lib/logic/` con tests de Vitest (270 en total). Las añadidas después del v1 (tipo de objetivo, informes por sección, consolidado, tabla de Cuerpo) están marcadas con su tanda.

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

### Métricas
- Volumen = Σ kg × reps.
- 1RM estimado (Epley) = kg × (1 + reps / 30), máximo por sesión. Si todas las series son con peso corporal (kg = 0), se grafica el máximo de repeticiones.

## Actividades
- Kcal estimadas = MET × peso corporal (último registro o 75 kg) × horas. MET: correr 9,8 · remo 7 · bici 7,5 · caminar 3,8 · vela 3 · pádel 6 · natación 7 · otro 5. Gimnasio: MET 5.
- Ritmo: correr y caminar en min/km; remo en min/500 m; natación en min/100 m; bici, vela y otros en km/h.
- GPS: descartar lecturas con precisión > 40 m, desplazamientos < 4 m y velocidades > 25 m/s. Al reanudar tras una pausa se empieza un segmento nuevo (no se suma la distancia del hueco).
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
- La marca manual (`ok`, `no`, `free`, `fast`) manda sobre el cálculo.

### Objetivo diario y compensación (`dayEval`)
- El día está **completo** cuando las tres tomas tienen alimentos o marca manual. Si no, está "en curso".
- Si alguna toma es libre → día "con comida libre".
- kcal > máximo del día (110 % en mantenimiento) → fuera.
- kcal < mínimo del día (80 % en mantenimiento) → fuera, salvo que haya algún ayuno.
- proteína < 85 % del objetivo → fuera.
- En otro caso → dentro.
- **Compensación:** si el día está dentro, toda toma que no cumplía por sí sola (sin marca manual) pasa a **compensada** y cuenta como cumplida.

### Cumplimiento de un periodo (`adhStats`)
- Cumplidas = `ok` + `fast` + compensadas + libres hasta `free_meals_per_week` × semanas del periodo.
- Total = tomas con estado (`ok`, `no`, `free`, `fast`, compensada).
- % = cumplidas / total. Objetivo por defecto 80 % (`adherence_target_pct`).

### Resumen por periodo (`periodSum`) — semana, mes, año
- % de comidas cumplidas (arriba).
- % de días en objetivo = días dentro / (días dentro + días fuera). Los días con libre y los incompletos no cuentan.
- Balance de kcal = Σ (kcal del día − objetivo) solo en días completos.
- Media diaria de kcal y macros de los días con registros.
- Gráfico: kcal por día (semana, mes) o media mensual (año) con línea del objetivo y colores dentro / fuera / libre / incompleto.
- **Semana actual:** kcal que quedan para cerrar la semana en objetivo = objetivo × (días completos pasados + días restantes) − kcal de días completos − kcal de hoy si aún no está completo; dividido entre los días restantes (hoy incluido si no está completo). Si la media resultante < mínimo diario del tipo de objetivo (80 % en mantenimiento), avisar "compensa poco a poco". En el gráfico del año, un mes está fuera si su media supera el máximo diario del tipo.

## Cuerpo
- Recordatorios independientes para peso y medidas: semanal (toca si el último registro es anterior al lunes de esta semana) o mensual (anterior al día 1 del mes).
- Variación de peso a 7 y 30 días; gráfico por registro, por semanas o por meses (media del periodo).
- Pliegues ISAK: 8 sitios; se guarda el sumatorio. (Pendiente, fase 2: % graso por fórmulas a elegir por el profesional y somatotipo.)
- Gráficos (tanda 3): valor al tocar, línea de tendencia y comparación de dos medidas en dos gráficos sincronizados.

## Calendario
Cada día muestra un punto azul si hubo gimnasio y uno turquesa si hubo otra actividad. Tocar un día lista lo hecho y permite añadir un entreno o actividad con esa fecha.

## Informes (tanda 3)

Cada sección tiene su pestaña interna «Informes», por semana o mes (últimos 12 periodos), con resumen del periodo actual y Excel:

- **Entrenar** (`/entrenar/informes`): sesiones y volumen por periodo, progreso por ejercicio (1RM estimado y peso máximo) y frecuencia por grupo muscular (una sesión cuenta una vez por grupo).
- **Comida** (`/comida/informes`): cumplimiento del plan (% de comidas), días en objetivo (solo días completos), kcal media diaria y macros frente al objetivo, balance.
- **Cuerpo** (`/cuerpo/informes`): evolución de peso, medidas y pliegues; tabla (ver abajo).
- **Actividad** (`/actividad/informes`): por deporte (los que más sesiones tienen y el resto en «Otros»): sesiones, horas, km y kcal estimadas.

~~Informes único semanal/mensual de H6~~: sustituido en la tanda 3 por los informes de cada sección más el consolidado.

La pestaña Informes es un **consolidado** (`src/lib/logic/consolidated.ts`):

- **Balance energético** (media diaria): kcal consumidas (días con comidas) frente a kcal quemadas con ejercicio (MET × peso × horas, gimnasio MET 5) repartidas entre los días transcurridos del periodo, y su diferencia. No incluye el gasto en reposo: sirve para comparar periodos, no como balance real (se explica en pantalla).
- **Balance acumulado**: suma de los balances frente al objetivo (`periodSum`, solo días completos).
- **Frases**: cambio medio del peso medio frente al periodo anterior, separando periodos con cumplimiento ≥ objetivo (80 %) y el resto; periodos con balance negativo y positivo; volumen medio en periodos con proteína media ≥ objetivo y el resto; kcal medias quemadas con ejercicio; balance acumulado y peso del primer al último periodo. Solo se muestra una comparación si hay datos en los dos grupos. Se avisa de que son relaciones, no causa.
- **Cuerpo · tabla**: una fila por registro o por mes (media), columnas peso, % graso, perímetros, 8 pliegues y sumatorio (si no está guardado se calcula). La diferencia compara con la fila anterior que tenga esa medida. En peso, % graso, cintura, cadera y pliegues, bajar se pinta en verde y subir en rojo; en pecho, brazo y muslo, en gris.
- **Excel**: el .xlsx se genera en el dispositivo (SheetJS); en móvil se abre la hoja de compartir y en ordenador se descarga.

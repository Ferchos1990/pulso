# 05 · Lógica de negocio

Estas reglas ya funcionan en `legacy/pulso-v1.html` y Fernando las ha validado usándolas. Pórtalas a funciones puras en `src/lib/logic/` con tests en Vitest. Si una regla parece mejorable, propónlo antes de cambiarla.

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

### Objetivo de cada toma (`mealTarget`)
- Si el usuario (o su profesional) tiene un plan por comidas activo, se usan sus valores.
- Si no: reparto del objetivo diario 20 % desayuno · 40 % comida · 40 % cena; mínimo de proteína = 70 % de la proteína de la toma.

### Evaluación automática de una toma (`mealRaw`)
Con las kcal y la proteína anotadas en la toma:
- kcal > 115 % del objetivo → **no cumple** ("Te pasaste X kcal").
- proteína < mínimo → **no cumple** ("Falta proteína").
- kcal < 70 % del objetivo → **no cumple** ("Te quedaste corto").
- En otro caso → **cumple**.
- La marca manual (`ok`, `no`, `free`, `fast`) manda sobre el cálculo.

### Objetivo diario y compensación (`dayEval`)
- El día está **completo** cuando las tres tomas tienen alimentos o marca manual. Si no, está "en curso".
- Si alguna toma es libre → día "con comida libre".
- kcal > 110 % del objetivo diario → fuera.
- kcal < 80 % → fuera, salvo que haya algún ayuno.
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
- **Semana actual:** kcal que quedan para cerrar la semana en objetivo = objetivo × (días completos pasados + días restantes) − kcal de días completos − kcal de hoy si aún no está completo; dividido entre los días restantes (hoy incluido si no está completo). Si la media resultante < 80 % del objetivo, avisar "compensa poco a poco".

## Cuerpo
- Recordatorios independientes para peso y medidas: semanal (toca si el último registro es anterior al lunes de esta semana) o mensual (anterior al día 1 del mes).
- Variación de peso a 7 y 30 días; gráfico por registro, por semanas o por meses (media del periodo).
- Pliegues ISAK: 8 sitios; se guarda el sumatorio. (Fase 2: % graso por fórmulas a elegir por el profesional y somatotipo.)

## Calendario
Cada día muestra un punto azul si hubo gimnasio y uno turquesa si hubo otra actividad. Tocar un día lista lo hecho y permite añadir un entreno o actividad con esa fecha.

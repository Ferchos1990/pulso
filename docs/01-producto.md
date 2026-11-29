# 01 · Producto

> Actualizado el 29-11-2026 para reflejar la app tal como está (entregas 0–8A, correcciones y tandas 2 y 3). Lo que ya no aplica está marcado como ~~tachado~~ o con **(no aplica)**. Estado y pendientes: [`ROADMAP.md`](ROADMAP.md).

## Visión

Pulso une en una sola app el entrenamiento, la nutrición y la composición corporal, y permite que el cliente trabaje solo o con su entrenador y su dietista-nutricionista, compartiendo con cada uno solo lo que decida.

**Propuesta diferencial:** cliente compartido entre entrenador y nutricionista, adherencia por comidas con compensación diaria, antropometría ISAK seria, en español (y después catalán) y con RGPD bien resuelto.

## Roles

| Rol | Qué puede hacer |
|---|---|
| **Cliente** | Todo lo del Pulso actual. Vincularse con profesionales, elegir qué comparte con cada uno y retirarlo cuando quiera. Ver quién ha accedido a sus datos. |
| **Profesional** | Panel con sus clientes, crear plantillas de rutinas y planes, asignarlos, ver los datos compartidos, comentar, tomar notas privadas, registrar medidas ISAK en consulta. |
| **Administrador** (Fernando) | Soporte técnico. Sin acceso a datos de salud por defecto. No hay panel de administración: se trabaja desde Supabase. |

Una misma cuenta puede ser cliente y profesional a la vez (un entrenador que registra sus propios entrenos). El modo profesional se activa en *Ajustes › Modo profesional* y da acceso a `/pro`.

## Bloques de datos y permisos

El cliente decide por cada profesional, con interruptores **apagados por defecto**:

| Permiso | Qué permite al profesional |
|---|---|
| `share_training` | Ver rutinas, entrenos, series, RPE y progreso de fuerza |
| `share_nutrition` | Ver comidas, macros, objetivos y adherencia |
| `share_body` | Ver peso, perímetros, % graso, pliegues y registrar mediciones en consulta |
| `share_activity` | Ver actividades (correr, remo…) y recorridos |
| `can_assign_training` | Crear y modificar rutinas para el cliente |
| `can_assign_nutrition` | Fijar objetivos diarios y plan por comidas |

## Flujos principales

### Vinculación
1. El profesional genera un **código de invitación** (8 caracteres, caduca en 14 días) y lo envía por WhatsApp o email.
2. El cliente, ya registrado, introduce el código en *Ajustes › Mis profesionales*.
3. Se crea el vínculo **activo pero sin permisos**. La app lleva al cliente a la pantalla de permisos con la explicación de cada bloque.
4. El cliente activa lo que quiera. Cada cambio queda registrado en `consent_events`.
5. El cliente o el profesional pueden terminar el vínculo. Al terminar, el profesional pierde el acceso al momento; el cliente conserva sus datos y las rutinas asignadas.

### Asignar rutina
El profesional crea una rutina (o parte de una plantilla) y la asigna. El cliente la ve en *Entrenar* con la etiqueta del profesional. El cliente puede usarla pero no editar su estructura (sí el descanso de cada ejercicio). El profesional también puede crear plantillas y asignarlas a varios clientes a la vez (solo a quien le permite asignar rutinas).

### Seguimiento
El panel `/pro` muestra cada cliente con un semáforo: cumplimiento del plan de comidas de la semana frente a su objetivo (80 % por defecto), entrenos de esta semana y la pasada, último registro y tendencia de peso. Alertas: 4 días sin registrar, cumplimiento por debajo del objetivo dos semanas seguidas, bajada de peso > 1 % semanal. Solo se calcula con los bloques que el cliente comparte.

### Objetivo nutricional (tanda 2)
El objetivo diario tiene un **tipo**: mantenimiento (por defecto), déficit o superávit. El tipo cambia los márgenes de kcal con los que una toma o el día cumplen (docs/05). Lo fija el cliente en *Ajustes › Objetivos diarios* o el profesional con permiso de asignar nutrición.

## Pantallas (como están hoy)

**Cliente** (mobile-first, pestañas inferiores; botón de Ajustes arriba en Hoy):

| Pestaña | Qué hay |
|---|---|
| **Hoy** | Kcal restantes y macros, accesos rápidos, semana (entrenos, km, minutos), cumplimiento del plan, **resumen de la semana pasada** (arriba y «Nuevo» los lunes) con dos relaciones y mini gráficos (peso frente a cumplimiento; kcal consumidas frente a gastadas), aviso de seguimiento de peso/medidas, comentarios recientes de profesionales, calendario mensual con detalle del día, últimos registros |
| **Entrenar** | Rutinas propias y asignadas (con etiqueta del profesional), editor, sesión con descanso y campana (funciona **sin cobertura**; lo terminado sin red se sincroniza solo), **semana de descarga**, historial (marca las semanas de descarga), entreno pasado. Pestaña interna **Informes** (con volumen frente a proteína) |
| **Actividad** | Tarjeta «Nueva actividad» con **grabación con GPS** como opción principal (aviso previo de mantener Pulso abierto y la pantalla encendida; si el iPhone se bloquea, se avisa del hueco y no se suma su distancia) y **registro manual** («Sin GPS») como alternativa, historial en lista, detalle con mapa de las actividades con recorrido. Pestaña interna **Informes** |
| **Comida** | Día con tres tomas (**desayuno, comida y cena**; ~~merienda~~ ya no existe), veredictos, marcas, buscador de alimentos con **categorías**, **escáner de código de barras** (Open Food Facts), botones para anotar una **opción del plan** con un toque y **repetir lo de ayer**, resumen semana/mes/año, etiqueta del tipo de objetivo. Pestaña interna **Informes** (con la relación entre comida, ejercicio y peso) |
| **Cuerpo** | Último peso, **media de 7 días** y variación sobre esa media, cintura y suma de pliegues, registrar peso/medidas/pliegues ISAK, **tabla** del histórico (por registro o por mes, diferencias en color), gráficos con tendencia y comparación de dos medidas, **Descargar en Excel**. Pestaña interna **Informes** |
| **Ajustes** | Perfil, objetivos diarios (con tipo), plan por comidas, entrenamiento (campana y descanso), mis profesionales (permisos, accesos, historial de consentimiento), modo profesional, importar desde Pulso v1, instalar en tu iPhone, información legal, sesión, borrar mi cuenta |

**Profesional** (`/pro`, escritorio y móvil): Clientes (lista con semáforo) · Ficha de cliente (pestañas **Resumen** semanal, Entrenamiento, Nutrición, Cuerpo, Actividad, Notas privadas, Comentarios; rutinas asignadas, objetivos y plan, mediciones en consulta) · Plantillas de rutinas · Invitar · Archivo (lo conservado de clientes que borraron su cuenta) · Seguridad (MFA).

- ~~Ajustes pro (datos profesionales, nº de colegiado)~~: los datos se dan al activar el modo profesional; no hay pantalla para editarlos después (pendiente menor, ver ROADMAP).
- ~~Plantillas de planes de comidas~~: solo hay plantillas de rutinas; el plan por comidas se edita por cliente.
- ~~Exportar datos~~ en Ajustes: hay Excel por sección e informes, pero **no** una exportación completa de todos los datos (pendiente, ver ROADMAP y docs/06).
- ~~Bloqueo local con PIN~~: no implementado (opcional, sin prioridad).

## Alcance

**MVP (fase 1) — hecho salvo lo marcado:** Pulso v1 portado + cuentas reales + vinculación y permisos + panel pro + asignación de rutinas y planes + comentarios + notas privadas + registro de accesos + PWA + textos legales en borrador. Sin pagos. Pendiente: puesta en producción (8B), Sentry, auditoría y revisión legal.

**Hecho por adelantado (estaba en fase 2):** importación del Pulso v1; informes por sección y consolidado; exportación a Excel.

**Fase 2:** Stripe (suscripción del profesional por tramos de clientes), notificaciones push web, informes PDF, chat, plantillas compartidas, importar archivos de relojes (FIT/GPX/TCX).

**Fase 3:** app nativa (Expo) con GPS en segundo plano, Apple Salud / Health Connect y relojes de cualquier marca (ver ROADMAP), catalán e inglés, plan Equipo/Centro, marca blanca.

**Fuera de alcance:** funciones médicas o terapéuticas, menores de 18 años, venta de datos, publicidad. Integración con Strava (sus condiciones no permiten mostrar los datos a terceros como el entrenador).

## Métricas de éxito del piloto

- El profesional piloto usa el panel al menos 3 días por semana.
- ≥ 70 % de sus clientes registran 3 o más días por semana durante 4 semanas.
- Cero incidentes de acceso indebido en las pruebas de permisos.

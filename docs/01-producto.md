# 01 · Producto

## Visión

Pulso une en una sola app el entrenamiento, la nutrición y la composición corporal, y permite que el cliente trabaje solo o con su entrenador y su dietista-nutricionista, compartiendo con cada uno solo lo que decida.

**Propuesta diferencial:** cliente compartido entre entrenador y nutricionista, adherencia por comidas con compensación diaria, antropometría ISAK seria, en español (y después catalán) y con RGPD bien resuelto.

## Roles

| Rol | Qué puede hacer |
|---|---|
| **Cliente** | Todo lo del Pulso actual. Vincularse con profesionales, elegir qué comparte con cada uno y retirarlo cuando quiera. Ver quién ha accedido a sus datos. |
| **Profesional** | Panel con sus clientes, crear plantillas de rutinas y planes, asignarlos, ver los datos compartidos, comentar, tomar notas privadas, registrar medidas ISAK en consulta. |
| **Administrador** (Fernando) | Soporte técnico. Sin acceso a datos de salud por defecto. |

Una misma cuenta puede ser cliente y profesional a la vez (un entrenador que registra sus propios entrenos).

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
El profesional crea una rutina (o parte de una plantilla) y la asigna. El cliente la ve en *Entrenar* con la etiqueta del profesional. El cliente puede usarla pero no editar su estructura (sí el descanso de cada ejercicio, como ahora).

### Seguimiento
El panel `/pro` muestra cada cliente con un semáforo: adherencia nutricional de la semana frente a su objetivo (80 % por defecto), entrenos hechos frente a planificados, último registro, tendencia de peso. Alertas: 4 días sin registrar, adherencia < objetivo dos semanas seguidas, bajada de peso > 1 % semanal.

## Pantallas del MVP

**Cliente** (mobile-first, pestañas inferiores): Hoy · Entrenar · Actividad · Comida · Cuerpo · Informes. Ajustes (perfil, objetivos, plan por comidas, mis profesionales, permisos, registro de accesos, exportar datos, borrar cuenta).

**Profesional** (`/pro`, escritorio y móvil): Clientes (lista con semáforo) · Ficha de cliente (pestañas Entrenamiento, Nutrición, Cuerpo, Actividad, Notas privadas, Comentarios) · Plantillas (rutinas y planes) · Invitar · Ajustes pro (datos profesionales, nº de colegiado, aceptación del contrato de encargo).

## Alcance

**MVP (fase 1):** todo el Pulso actual portado + cuentas reales + vinculación y permisos + panel pro + asignación de rutinas y planes + comentarios + notas privadas + registro de accesos + PWA + textos legales. Sin pagos.

**Fase 2:** Stripe (suscripción del profesional por tramos de clientes), notificaciones push web, informes PDF, chat, plantillas compartidas, importación del Pulso v1.

**Fase 3:** app nativa con Expo (GPS en segundo plano, HealthKit / Health Connect), catalán e inglés, plan Equipo/Centro, marca blanca.

**Fuera de alcance:** funciones médicas o terapéuticas, menores de 18 años, venta de datos, publicidad.

## Métricas de éxito del piloto

- El profesional piloto usa el panel al menos 3 días por semana.
- ≥ 70 % de sus clientes registran 3 o más días por semana durante 4 semanas.
- Cero incidentes de acceso indebido en las pruebas de permisos.

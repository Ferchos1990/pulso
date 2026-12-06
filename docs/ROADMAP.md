# ROADMAP · Pulso

> Estado a **06-12-2026**. Lo hecho, en detalle, está en [`CHANGELOG.md`](../CHANGELOG.md).
> Cuando se termine o aparezca un pendiente, se actualiza este archivo.

## Estado de las entregas

| Entrega | Qué | Estado | PR |
|---|---|---|---|
| 0 | Esqueleto: Next.js 16, Tailwind, shadcn/ui, Supabase, pestañas, tests | ✅ Hecha | #1, #2 |
| 1 | Cuentas y perfil (registro, login, ajustes, borrar cuenta) + acceso simplificado | ✅ Hecha | #3, #4, #5 |
| 2 | Entrenar (rutinas, sesión, descanso y campana, historial) | ✅ Hecha | #6 |
| 3 | Comida y adherencia (tomas, veredictos, compensación, resumen, plan) | ✅ Hecha | #7 |
| 4 | Cuerpo, Actividad (GPS), Hoy, Calendario e Informes | ✅ Hecha | #8 |
| 5 | Importar desde Pulso v1 | ✅ Hecha | #9 |
| 6 | Modo profesional, MFA y vinculación con permisos | ✅ Hecha | #10 |
| 7 | Panel del profesional | ✅ Hecha | #11 |
| 8A | Lanzamiento (parte A): PWA, legal en borrador, cabeceras, borrado de cuenta | ✅ Hecha | #12 |
| Correcciones | Alta MFA en el servidor, velocidad, categorías de alimentos | ✅ Hecha | #13 |
| Tanda 2 | Tipo de objetivo (déficit/mantenimiento/superávit) y rediseño de Actividad | ✅ Hecha | #14 |
| Tanda 3 | Tabla de Cuerpo, Excel, informes por sección y consolidado | ✅ Hecha | #15 |
| Tanda 4 | Comida rápida (opciones, repetir, escáner), media de 7 días, entreno sin cobertura, descargas, resumen semanal, sin pestaña Informes | ✅ Hecha | #17 |
| GPS | GPS de vuelta como opción principal en Actividad, aviso previo, huecos por bloqueo, pantalla encendida | ✅ Hecha | #18 |
| Datos de prueba | Reglas para los usuarios de prueba reales de pulso-dev; tests solo con emails `test+` | ✅ Hecha | #19 |
| Limpieza e2e | Borrados 15 usuarios huérfanos de los tests; limpieza garantizada aunque fallen | ✅ Hecha | #20 |
| Tanda 5 | Barras por toma, «Desde» en Cuerpo, sin comidas libres, pantalla Alimentos, importar recorridos GPX/TCX | ✅ Hecha | #21 |
| Tanda 6 | Metas anuales con celebración, notificaciones push y revisión anual; rango aceptable y objetivo ajustado en Comida | ✅ Hecha | #22 |
| Metas propia | Metas como 6.ª pestaña, «Objetivos nutricionales» en Ajustes, tipos con ejemplos, «bajar 2 kg», meta libre | ✅ Hecha | #23 |
| Tanda 7 | Meal prep semanal (lotes, plan de la semana, «Cumplí el meal prep», propuesta del profesional) y rediseño de la pestaña Metas | ✅ Hecha | #24 |
| **8B** | **Puesta en producción** | ⏳ Pendiente | — |

Comprobado el 07-12-2026 (tanda 7): las 17 migraciones aplicadas en pulso-dev, `rls_checks.sql` en verde (sección 18 nueva),
lint, typecheck, 367 tests, build y Playwright en verde.

## Pendientes

### 1. Puesta en producción (entrega 8B)

> ⚠️ Desde el 29-11-2026 **pulso-dev ya tiene usuarios de prueba reales** (conocidos de Fernando).
> Mientras no exista `pulso-prod`, pulso-dev se trata como producción: nunca `db reset`, nunca borrar
> usuarios o datos ajenos, tests solo con emails `test+` (reglas en `CLAUDE.md`). Conviene adelantar
> la creación de `pulso-prod`, la rotación de la clave secreta y la revisión legal (puntos 1 y 3).

Las marcadas con 👤 las tiene que hacer Fernando (Claude Code le dará los pasos exactos).

- [ ] 👤 **Cuentas a tu nombre:** revisar si el equipo de Vercel **«documate1»** es del trabajo y, si lo es, **mover Pulso a tu cuenta personal** (o de la sociedad titular). Hacerlo antes de contratar planes de pago y de conectar el dominio.
- [ ] 👤 **Dominio propio** (comprarlo y conectarlo en Vercel).
- [ ] 👤 **Emails con SMTP propio** (Resend o Brevo) con el dominio, y plantillas en español.
- [ ] **Reactivar la confirmación de email** (`AUTH_EMAIL_CONFIRMATION=on` + *Confirm email* en Supabase) y **mostrar «recuperar contraseña»** (`AUTH_PASSWORD_RECOVERY=on`). El código ya está hecho y apagado. Probar los enlaces de `token_hash`.
- [ ] 👤 **Crear `pulso-prod`** en Supabase (Irlanda eu-west-1, plan Pro con copias diarias), MFA TOTP activada, contraseñas filtradas activadas, URLs de redirección del dominio.
- [ ] Aplicar las 12 migraciones en `pulso-prod` y configurar las variables de producción en Vercel (Preview sigue con pulso-dev). **Nunca** ejecutar `rls_checks.sql` en producción.
- [ ] 👤 **Cambiar (rotar) la clave secreta de Supabase** (`sb_secret_…`) y ponerla solo en Vercel. La actual ha estado en el ordenador de desarrollo.
- [ ] 👤 **Importar tus datos** del Pulso v1 en tu cuenta real de producción (*Ajustes › Importar desde Pulso v1*) y comprobar el historial.
- [ ] Prueba de restauración de una copia de seguridad.
- [ ] Vercel Pro (uso comercial) y aceptar los DPA de Supabase, Vercel y el proveedor de email.

### 2. Auditoría de seguridad externa

- [ ] Preparar `docs/AUDITORIA.md` (H11): uso de la clave secreta, políticas RLS de cada tabla, validación zod en todas las server actions, datos de salud en logs, secretos en el repositorio, dependencias (incluido `xlsx` desde el CDN de SheetJS).
- [ ] Contratar a un desarrollador externo que revise RLS y autenticación antes de meter datos de terceros (500–2.000 € orientativo).

### 3. Revisión legal de los textos

- [ ] Revisar los borradores de `/legal/privacidad`, `/legal/condiciones`, `/legal/profesionales` (contrato de encargo v1) y `/legal/cookies`, el texto de permisos y el aviso de bienestar. Al cambiarlos, subir `LEGAL_VERSION` (`src/lib/legal.ts`) o `dpa_version`.
- [ ] Lista bloqueante de [`06-legal-rgpd.md`](06-legal-rgpd.md): titular, registro de tratamientos, EIPD, aviso legal, procedimientos de brechas y derechos, DPA de proveedores.
- [ ] **Notificaciones push (tanda 6):** mencionar en la política de privacidad que, si el usuario las activa, el aviso pasa por el servicio de notificaciones de Apple, Google o Mozilla (cifrado, sin valores de salud) y que se guarda la suscripción del dispositivo hasta que las desactive o cierre sesión.

### 4. Pendientes técnicos anotados en entregas anteriores

- [ ] **Sentry** sin datos personales (quedó pendiente de H10).
- [ ] **Revisión completa de accesibilidad** (etiquetas, contraste AA, 44 px) en todas las pantallas (pendiente de H10).
- [ ] **Exportar todos mis datos** (descarga completa, p. ej. JSON o Excel con todas las hojas) en Ajustes: hoy solo hay Excel por sección. Lo pide el RGPD (portabilidad).
- [ ] Pantalla para que el profesional **edite sus datos** (tipo, nº de colegiado, nombre comercial) después del alta.
- [ ] Lo que cambia otra persona (p. ej. el profesional asigna una rutina) tarda hasta 5 min en verse sin recargar, por la caché de pantallas. Valorar refresco al volver a la app.
- [ ] Revisar los valores de los alimentos base iniciales con BEDCA (comentario de la migración 0003).
- [ ] Valorar el **enlace mágico** para entrar sin contraseña (opcional).
- [ ] Actualizar la CLI de Supabase (v3.2.0 → v3.4.0) y repasar dependencias.
- [ ] Bloqueo local con PIN (opcional, sin prioridad).

### 4b. Pendientes de la tanda 4

- [x] ~~GPS oculto en la web~~: revertido el 29-11-2026. El GPS vuelve a ser la opción principal en Actividad, con aviso previo, pantalla encendida y detección de huecos por bloqueo.
- [ ] **GPS en segundo plano** (seguir grabando con el iPhone bloqueado): solo con la app nativa (fase 3). En la web, el hueco se avisa y no suma distancia.
- [ ] Sin cobertura solo funcionan **Entrenar y la sesión** (rutinas ya guardadas). Crear o editar rutinas, Comida o Cuerpo sin red: no.
- [ ] Copia sin conexión: se renueva al abrir la app; si se crea una rutina y se pierde la red sin volver a abrir la app, puede no estar en la copia.
- [ ] Las opciones del plan solo se crean desde el buscador de alimentos (no hay plantillas de opciones ni copiar entre tomas).
- [ ] Open Food Facts: los valores vienen de una base abierta; valorar aviso de atribución en la página legal y revisar la licencia ODbL en la revisión legal.
- [ ] Resumen semanal: sin aviso push (la base de notificaciones ya existe desde la tanda 6).

### 4c. Pendientes de la tanda 5

- [ ] **Importar FIT** (el formato binario de Garmin y Coros): de momento solo GPX y TCX.
- [ ] Importar recorrido: el deporte se elige para todos los archivos de una vez (no uno por archivo). No se leen pulsaciones ni cadencia.
- [ ] El desnivel solo se calcula en actividades importadas con altitud (la grabación propia no guarda altitud).
- [ ] «Desde» en Cuerpo se recuerda en cada dispositivo (no se sincroniza entre el iPhone y el ordenador).
- [ ] `user_settings.free_meals_per_week` y las marcas `free` antiguas siguen en la base de datos sin uso; se pueden borrar en una migración futura si Fernando lo aprueba.

### 4d. Pendientes de la tanda 6

- [ ] **Claves VAPID en Vercel** (Fernando): sin ellas, el interruptor de avisos sale como «no disponible» en la app publicada. Pasos en el resumen de la tanda 6 y en `.env.example`.
- [ ] Notificaciones solo de metas. Faltan recordatorios (pesarse, comidas) y aviso de comentario nuevo del profesional.
- [ ] Una meta semanal o mensual cuenta como **cumplida en el año** si se cumple el 80 % de sus semanas o meses (`PERIODIC_YEAR_SHARE`). Si Fernando prefiere otra regla, se cambia en `src/lib/logic/goals.ts`.
- [ ] Metas de nutrición: el % de semanas o meses solo se cierra al terminar el año; la meta del año no se celebra con push (se ve en la revisión anual).
- [ ] El profesional ve las metas pero no puede crearlas ni proponerlas. Las metas libres no las ve (decisión de privacidad; si se quiere compartir, haría falta un interruptor por meta).
- [ ] Metas libres: no avisan con push al cumplirlas (se marcan a mano dentro de la app y la celebración sale allí mismo).
- [ ] Las metas antiguas de tipo «Nutrición» se siguen viendo, pero ya no se pueden crear. Si se quieren retirar del todo, decidir qué hacer con las existentes.
- [ ] Objetivo ajustado: solo kcal (las macros de las tomas que faltan no se ajustan).

### 4e. Pendientes de la tanda 7

- [ ] Meal prep: sin lista de la compra (sumar los ingredientes de los lotes de la semana sería el siguiente paso natural).
- [ ] Meal prep: una sola cosa planificada por toma (un lote **o** una comida suelta). Si hace falta combinar, se puede crear un lote o una comida suelta con todo.
- [ ] Meal prep: «Copiar semana anterior» solo rellena las tomas vacías (no sustituye). Las raciones de un lote se cuentan en todas las semanas: si se copia una semana entera, el lote puede quedar en «faltan N» (aviso, no bloqueo).
- [ ] Meal prep: sin aviso push cuando el profesional propone una semana.
- [ ] Metas: «Bajar 2 kg» con un toque necesita un peso registrado; si no hay, se muestra el error (no abre el formulario relleno).
- [ ] Metas: una meta anual recién creada con 0 sale «Por detrás» desde el primer día (regla de ritmo de la tanda 6 sin cambios).

### 5. Fase 2 (después del piloto)

- [ ] Pagos con Stripe para profesionales (tabla `subscriptions` ya creada, sin usar).
- [ ] Notificaciones web push de recordatorios y comentario nuevo (las de metas ya existen desde la tanda 6).
- [ ] Informes PDF para consulta, chat, plantillas de planes de comidas y plantillas compartidas.
- [ ] % graso por fórmulas ISAK y somatotipo.
- [ ] Catalán e inglés (`next-intl`, aún no instalado).

### 6. Futuro: relojes deportivos de cualquier marca

Objetivo: que las actividades de Garmin, Coros, Polar, Suunto, Apple Watch, etc. lleguen a Pulso
y **el entrenador pueda verlas** (con el permiso de actividad del cliente).

1. [x] **Importar archivos GPX y TCX** desde Actividad (tanda 5). Funciona con cualquier marca, sin acuerdos con terceros, y encaja con `activities.track`. [ ] Falta **FIT**.
2. [ ] **Agregador europeo** (un servicio que conecta con muchas marcas a la vez, con servidores en la UE) para sincronizar sin subir archivos. Requiere contrato de encargo y actualizar privacidad/EIPD.
3. [ ] **Apple Salud (HealthKit) y Health Connect (Android)**: solo con **app nativa** (Expo), que también da GPS en segundo plano.
4. ❌ **Strava: evitar.** Sus condiciones de API no permiten mostrar los datos de un usuario a otras personas, así que el entrenador no podría verlos.

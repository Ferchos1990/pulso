# 06 · Legal y RGPD

Resumen operativo para construir el producto. Los textos son **borradores de trabajo** para revisar antes de usarlos con usuarios reales.

> Actualizado el 29-11-2026: estado de la lista bloqueante marcado. Las páginas `/legal/privacidad`, `/legal/condiciones`, `/legal/profesionales` (contrato de encargo v1; `/legal/contrato-encargo` redirige) y `/legal/cookies` están publicadas **como borrador** y pendientes de revisión jurídica.

## Calificación

- Peso, perímetros, % graso, pliegues, dieta orientada a objetivos de salud, lesiones: **datos relativos a la salud** (art. 4.15 y art. 9 RGPD).
- Base jurídica: **consentimiento explícito** (art. 9.2.a), separado de la aceptación de condiciones, granular por finalidad y bloque, y tan fácil de retirar como de dar (art. 7.3).
- Solo **mayores de 18 años** en el MVP.
- Finalidad declarada: **bienestar y rendimiento deportivo**. Sin finalidad médica, para quedar fuera del Reglamento (UE) 2017/745 de productos sanitarios.

## Roles

| Situación | Responsable | Encargado |
|---|---|---|
| Usuario que usa Pulso solo | Pulso (titular) | Supabase, Vercel, proveedor de email (subencargados) |
| Datos que el cliente comparte con un profesional, para el servicio del profesional | El profesional (para su servicio) | Pulso, con contrato de encargo (art. 28) |
| Notas privadas y mediciones de consulta del profesional | El profesional | Pulso |

Documentar este reparto en la EIPD y en la política de privacidad. Pulso no usa los datos del espacio del profesional para fines propios.

## Antes del primer usuario real (bloqueante)

- [ ] Titular definido (persona física o sociedad), **separado** de cualquier empresa en la que trabaje Fernando. *Revisar si el equipo de Vercel «documate1» es del trabajo y mover Pulso a la cuenta personal.*
- [ ] Registro de actividades de tratamiento (art. 30).
- [ ] Evaluación de impacto (art. 35) — herramienta *Gestiona EIPD* de la AEPD.
- [ ] Política de privacidad por capas, aviso legal (LSSI) y política de cookies (solo técnicas en el MVP: sin banner de analítica si no hay analítica). *Borradores publicados en `/legal/*`; falta revisión jurídica y el aviso legal con los datos del titular.*
- [ ] Condiciones de uso para clientes y condiciones para profesionales. *Borrador publicado; se aceptan en el registro con fecha y versión (`terms_accepted_at`, `terms_version`).*
- [x] Contrato de encargo (DPA) para profesionales, aceptado al activar el modo profesional (`dpa_version`, fecha puesta por la base de datos). *El texto v1 está pendiente de revisión jurídica.*
- [ ] Contratos de encargo firmados o aceptados con Supabase, Vercel, Stripe y el proveedor de email; lista pública de subencargados; garantías de transferencia (Marco de Privacidad UE-EE. UU. o cláusulas tipo).
- [x] Datos en región UE (Supabase Irlanda eu-west-1, funciones de Vercel en `dub1` Dublín). *Repetir al crear `pulso-prod`.*
- [ ] Procedimiento de brechas (notificación a la AEPD en 72 h, art. 33) y de ejercicio de derechos (un mes).
- [ ] Exportación de datos y **borrado de cuenta desde la app** (también lo exige Apple). *Borrado: hecho (conserva lo del profesional, migración 0008). Exportación: solo Excel por sección; falta una descarga completa de todos los datos (portabilidad, art. 20).*
- [ ] Auditoría de seguridad de RLS y autenticación (externa; ver ROADMAP).

## Profesionales

- **Dietistas-nutricionistas:** profesión sanitaria (Ley 44/2003), con secreto profesional. Si usan Pulso como historia clínica, la conservación la marca su normativa (Ley 41/2002; en Cataluña, Ley 21/2000). Por eso las notas privadas y las mediciones de consulta son del profesional y no se borran cuando el cliente se va: se bloquean para el resto y el profesional puede exportarlas.
- **Entrenadores:** en Cataluña, Ley 3/2008 de profesiones del deporte. Al darse de alta declaran su cualificación y aceptan que la prescripción es responsabilidad suya.

## Textos base

### Pantalla de permisos (al aceptar una invitación)

> **{Nombre} quiere hacerte seguimiento en Pulso**
> Tú decides qué puede ver. Puedes cambiarlo o retirarlo cuando quieras en *Ajustes › Mis profesionales*, y verás cada vez que acceda a tus datos.
>
> ☐ **Entrenamiento** — tus rutinas, entrenos, series, pesos y RPE.
> ☐ **Nutrición** — lo que comes, tus objetivos y tu cumplimiento del plan.
> ☐ **Cuerpo** — peso, medidas, % graso y pliegues. También podrá registrar mediciones que te haga en consulta.
> ☐ **Actividades** — tus salidas (correr, remo, bici…) y sus recorridos.
> ☐ **Puede asignarme rutinas**
> ☐ **Puede fijar mis objetivos y mi plan de comidas**
>
> Al activar estos permisos consientes expresamente que {Nombre} trate estos datos, algunos relativos a tu salud, para prestarte su servicio de entrenamiento o nutrición. {Nombre} es responsable de ese tratamiento; Pulso solo lo aloja por su cuenta. [Más información]

### Alta como profesional

> Para usar Pulso con tus clientes debes aceptar el **Contrato de encargo del tratamiento** (v1). En él Pulso se compromete a tratar los datos de tus clientes solo siguiendo tus instrucciones, con medidas de seguridad, confidencialidad y en la UE.
> ☐ Declaro que tengo la cualificación necesaria para mi actividad y que soy responsable de mis pautas.
> ☐ He leído y acepto el contrato de encargo.

### Aviso permanente (publicado en Ajustes)

> Pulso es una herramienta de bienestar y seguimiento deportivo. No sustituye el consejo médico. Consulta con un profesional sanitario antes de empezar un plan de entrenamiento o alimentación, especialmente si tienes alguna patología.

## Contenido mínimo del contrato de encargo (art. 28.3)

Objeto, duración, naturaleza y finalidad; tipos de datos (incluidas categorías especiales) y de interesados; instrucciones documentadas; confidencialidad del personal; medidas del art. 32; subencargados (lista y aviso de cambios con derecho de oposición); asistencia en derechos, brechas y EIPD; devolución o supresión al terminar; auditorías; transferencias internacionales.

## Integraciones con relojes y salud (futuro)

- Importar archivos FIT/GPX/TCX: los sube el propio usuario; mismo tratamiento que una actividad manual.
- Agregador europeo, Apple Salud o Health Connect: nuevo subencargado o nueva fuente de datos de salud → actualizar registro de tratamientos, EIPD, política de privacidad y lista de subencargados antes de activarlo.
- **Strava descartado:** sus condiciones de API no permiten mostrar los datos de un usuario a otras personas (el entrenador).

## Producto y tiendas (fase 3)

- Apple 5.1.1 (borrado de cuenta), 5.1.3 (datos de salud y HealthKit: no publicidad, no venta), 1.4.1 (sin afirmaciones médicas). Etiquetas de privacidad.
- Google Play: declaración de apps de salud, permisos de Health Connect y sección de seguridad de datos.
- Cobro a profesionales en la web (Stripe); revisar las normas de pagos de Apple vigentes antes de publicar.

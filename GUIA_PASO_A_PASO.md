# Guía paso a paso · Pulso v2 con Claude Code, GitHub, Supabase y Vercel

> **Actualizado el 29-11-2026.** Pasos 1 a 5 ya hechos (con un solo proyecto, `pulso-dev`); el 6 (importar tus datos) se hará en `pulso-prod`. Lo que falta (crear `pulso-prod`, dominio, SMTP…) está en [`docs/ROADMAP.md`](docs/ROADMAP.md), entrega 8B. Correcciones sobre el texto original: la región de Supabase es **Irlanda (eu-west-1)**, no Fráncfort; la CLI se usa con `--remote` (ver CLAUDE.md); `main` la fusiona Claude Code mediante pull request; la confirmación de email está **desactivada** hasta tener SMTP.

Esta guía te lleva de cero a tener Pulso v2 publicado con tu entrenador como piloto. Está pensada para hacerla en un ordenador. Ya conoces estas herramientas por Liviô, así que algunos pasos te sonarán; las diferencias importantes están marcadas con ⚠️. Los nombres de menús de Supabase y Vercel cambian a veces: si no encuentras uno, búscalo por su nombre en la documentación de cada servicio.

**Tiempo orientativo:** preparación, 1–2 tardes. Construcción (hitos H0–H11), 2–4 meses a tiempo parcial.

---

## Paso 0 · Decisiones previas (⚠️ importantes)

1. **Titular de Pulso.** Crea todas las cuentas (GitHub, Supabase, Vercel, dominio) a tu nombre o al de la sociedad que vaya a explotar Pulso. **No uses organizaciones, equipos ni correos del trabajo**, para que no haya dudas sobre quién es el titular del producto y de los datos.
2. **Correo del proyecto.** Recomendable uno propio (por ejemplo `hola@tudominio`) para las cuentas y para enviar los emails de la app.
3. **Proyectos separados.** Pulso tendrá sus propios proyectos de Supabase y Vercel, separados de Liviô. No compartas bases de datos entre productos: Pulso guarda datos de salud.

---

## Paso 1 · Herramientas en tu ordenador

Ya las tienes por Liviô; solo comprueba que están al día:

- **Node.js** LTS (`node -v`).
- **Git** (`git --version`).
- **Claude Code** actualizado. Documentación: https://docs.claude.com/en/docs/claude-code/overview
- **Supabase CLI**: se usa con `npx supabase …`, sin instalar nada global.
- Una **app de autenticación** en el móvil (Google Authenticator, 1Password…) para la MFA de profesional.

No hace falta Docker: trabajaremos con un proyecto de Supabase en la nube para desarrollo.

---

## Paso 2 · Repositorio en GitHub

1. En GitHub: **New repository** → nombre `pulso` → **Private** → sin README (lo aporta este paquete).
2. En tu ordenador:
   ```bash
   git clone https://github.com/<tu-usuario>/pulso.git
   cd pulso
   ```
3. Copia **todo el contenido de este paquete** dentro de la carpeta `pulso` (incluido `.env.example`).
4. Crea `.gitignore` (Claude Code lo completará en H0, pero asegúrate ya de que excluye `.env*.local` y `node_modules`):
   ```bash
   printf ".env*.local\nnode_modules\n.next\n.vercel\n" > .gitignore
   git add .
   git commit -m "Documentación inicial de Pulso v2"
   git push
   ```
5. ⚠️ Protege la rama principal: *Settings › Branches › Add rule* para `main` → "Require a pull request before merging". Así todo cambio pasa por un pull request con su preview.

---

## Paso 3 · Supabase: dos proyectos en la UE

### 3.1 Crear los proyectos
1. En https://supabase.com crea una **organización nueva** para Pulso (no reutilices la de Liviô ni ninguna del trabajo).
2. Crea el proyecto **`pulso-dev`** → región **West EU (Ireland)** ~~Central EU (Frankfurt)~~ → guarda la contraseña de la base de datos en tu gestor de contraseñas.
3. Crea **`pulso-prod`** igual, también en Irlanda (eu-west-1). *(Pendiente, entrega 8B.)* Para producción pasa la organización a **plan Pro** (copias de seguridad diarias y sin pausas por inactividad).
4. ⚠️ Consigue el **DPA** (contrato de encargo) de Supabase: búscalo en la sección legal de la web de Supabase o en los ajustes de la organización, y guárdalo firmado o aceptado. Lo necesitarás para tu registro de tratamientos.

### 3.2 Configurar la autenticación (en los dos proyectos)
*Authentication › Sign In / Providers* y *URL Configuration*:
- Email: activado, **Confirm email** activado.
- Contraseña mínima: 10 caracteres; activa la protección de contraseñas filtradas si tu plan la incluye.
- **Site URL:** dev → `http://localhost:3000`; prod → `https://tudominio`.
- **Redirect URLs:** añade `http://localhost:3000/**` y `https://*-<tu-usuario>.vercel.app/**` en dev; `https://tudominio/**` en prod.
- *Authentication › Multi-Factor*: activa **TOTP**.
- *Authentication › Emails*: más adelante configura SMTP propio (Resend o Brevo) y traduce las plantillas al español.

### 3.3 Aplicar las migraciones a dev
Desde la carpeta del repositorio:
```bash
npx supabase login
npx supabase init                     # crea supabase/config.toml (si pregunta, no sobrescribas migrations)
npx supabase link --project-ref <ref-de-pulso-dev>   # el ref está en la URL del proyecto
npx supabase db push --remote         # aplica todas las migraciones (hoy 11)
```
Comprueba en *Table Editor* que aparecen las tablas, y en *exercises* y *foods* los datos base.

### 3.4 Probar los permisos
*SQL Editor* → pega el contenido de `supabase/tests/rls_checks.sql` → **Run**. Debe terminar con:
`OK: todas las pruebas de permisos han pasado`.
(Si el insert en `auth.users` diera error en tu proyecto, crea los 4 usuarios de prueba desde *Authentication › Users* con esos mismos ids y quita ese insert.)

### 3.5 Claves
*Project Settings › API* de `pulso-dev`:
- `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
- `anon public` → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `service_role` → `SUPABASE_SERVICE_ROLE_KEY` ⚠️ secreta: nunca en el navegador ni en GitHub.

Crea `.env.local` copiando `.env.example` y rellénalo con las claves de **dev**.

---

## Paso 4 · Vercel

1. En https://vercel.com, con tu cuenta personal o de la sociedad: **Add New › Project** → importa el repositorio `pulso`. Framework: Next.js.
2. **Environment Variables:**
   - Entorno **Preview** y **Development** → claves de `pulso-dev`.
   - Entorno **Production** → claves de `pulso-prod`, y `NEXT_PUBLIC_SITE_URL=https://tudominio`.
   - `SUPABASE_SERVICE_ROLE_KEY` solo donde haga falta (borrado de cuenta y, en fase 2, webhooks).
3. *Settings › Functions* → región **Dublin (dub1)**, junto a la base de datos (eu-west-1). Ya viene fijada en `vercel.json`.
4. ⚠️ Plan: para uso comercial, Vercel exige **Pro**. Puedes empezar en Hobby mientras desarrollas y pasar a Pro antes del piloto con usuarios reales. Revisa y acepta su DPA.
5. El primer despliegue fallará hasta que exista la app (H0). Es normal.
6. Dominio (cuando lo tengas): *Settings › Domains* → añade `tudominio` y sigue las instrucciones de DNS.

**Cómo funciona a partir de aquí:**
- Cada rama que subas genera una **URL de preview** (conectada a `pulso-dev`) que puedes abrir en el iPhone.
- Al hacer **merge a `main`** se publica en **producción** (conectada a `pulso-prod`).

---

## Paso 5 · Trabajar con Claude Code

1. Abre la terminal en la carpeta `pulso` y lanza `claude`.
2. Primer mensaje (comprobación):
   ```
   Lee CLAUDE.md, README.md y todos los documentos de docs/. Resúmeme en 10 líneas qué vamos a construir,
   cómo están organizados los permisos y qué dudas tienes antes de empezar el hito H0.
   ```
3. Resuelve sus dudas y sigue los hitos de `docs/07-hitos-y-prompts.md` en orden: **H0 → H11**.

**Ciclo de cada hito:**
1. `/clear` y pega el prompt del hito.
2. Revisa el plan que propone. Si toca permisos, datos de salud o pagos, pide que te lo explique en sencillo.
3. Deja que implemente. Pídele que ejecute `lint`, `typecheck` y `test`.
4. Si hay migraciones nuevas: aplícalas en dev (`npx supabase db push`) y vuelve a ejecutar `rls_checks.sql`.
5. Que haga commit y push de la rama; abre el **pull request** en GitHub.
6. Prueba la **URL de preview** en el iPhone. Si algo falla, cuéntaselo (ver "Cómo pedir cambios" en docs/07).
7. Cuando esté bien: **merge**. Producción se actualiza sola, pero las migraciones de prod se aplican a mano (paso 7).

---

## Paso 6 · Tus datos del Pulso actual

1. En el Pulso actual: **Ajustes (engranaje en Hoy) › Descargar copia (JSON)**. Guarda el archivo en un lugar seguro.
2. Cuando esté hecho el hito H7, ve a Pulso v2 › Ajustes › **Importar desde Pulso v1** y súbelo.
3. Comprueba el historial, el plan por comidas y las medidas. Mantén el Pulso actual hasta que confirmes que todo está.

---

## Paso 7 · Pasar a producción

Cuando H0–H11 estén terminados:
1. Enlaza la CLI con producción y aplica las migraciones:
   ```bash
   npx supabase link --project-ref <ref-de-pulso-prod>
   npx supabase db push
   npx supabase link --project-ref <ref-de-pulso-dev>   # vuelve a dev para seguir trabajando
   ```
   ⚠️ **Nunca** ejecutes `rls_checks.sql` ni datos de prueba en producción.
2. Haz el merge final a `main` y comprueba la web en `tudominio`.
3. Crea tu cuenta real, activa la MFA, importa tus datos.
4. Completa la **lista bloqueante de docs/06** (registro de tratamientos, EIPD, textos legales publicados, DPA de proveedores, auditoría de seguridad).
5. Pide a tu entrenador que se registre, active el modo profesional y te envíe un código de invitación. Acéptalo y activa los permisos que quieras.

---

## Paso 8 · Durante el piloto

- Recoge opiniones cada dos semanas (qué usa, qué le falta, qué le sobra).
- Mira los errores en Sentry y los registros de Vercel.
- Cada cambio de base de datos: migración nueva → dev → `rls_checks.sql` → prod.
- Revisa cada mes que la copia de seguridad de Supabase existe y que sabes restaurarla.

---

## Costes previstos

| Concepto | Cuándo | Coste aprox. |
|---|---|---|
| Supabase Pro (prod) | Antes del piloto | ~25 $/mes |
| Vercel Pro | Antes del piloto | ~20 $/mes |
| Dominio | Ahora | ~15 €/año |
| Email transaccional | Piloto | 0–20 €/mes |
| Auditoría de seguridad externa | Antes de datos de terceros | 500–2.000 € |
| Revisión legal de textos (si no la haces tú) | Antes del piloto | Variable |
| Apple Developer (fase 3) | App nativa | 99 $/año |

Precios orientativos: compruébalos en cada web antes de contratar.

---

## Resumen de la lista de comprobación

- [ ] Cuentas a nombre del titular de Pulso, separadas del trabajo y de Liviô
- [ ] Repositorio privado con `main` protegida
- [ ] `pulso-dev` (✅) y `pulso-prod` (pendiente) en Irlanda; DPA de Supabase aceptado
- [ ] Migraciones aplicadas en dev y `rls_checks.sql` en verde
- [ ] Vercel con variables por entorno y región `dub1`
- [ ] Hitos H0–H11 completados
- [ ] Datos del Pulso v1 importados
- [ ] Lista legal bloqueante de docs/06 completada
- [ ] Auditoría de seguridad hecha
- [ ] Piloto con tu entrenador en marcha

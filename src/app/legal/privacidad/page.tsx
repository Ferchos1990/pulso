import type { Metadata } from "next";
import Link from "next/link";
import { DocMeta } from "@/components/legal/doc-meta";
import { OWNER, WELLNESS_NOTICE } from "@/lib/legal";

export const metadata: Metadata = { title: "Política de privacidad" };

// Borrador basado en docs/06. PENDIENTE: revisión jurídica y datos del titular antes del primer usuario real.
export default function PrivacidadPage() {
  return (
    <>
      <h1>Política de privacidad</h1>
      <DocMeta />

      <section aria-labelledby="resumen">
        <h2 id="resumen">Lo esencial (primera capa)</h2>
        <table>
          <tbody>
            <tr>
              <th scope="row">Responsable</th>
              <td>
                {OWNER.name} ({OWNER.taxId}), {OWNER.address}. Contacto: {OWNER.email}.
              </td>
            </tr>
            <tr>
              <th scope="row">Finalidades</th>
              <td>
                Darte una cuenta y que registres tus entrenos, actividades, comidas y medidas para tu bienestar y
                rendimiento deportivo; y, si tú lo decides, compartirlos con tu entrenador/a o dietista-nutricionista.
              </td>
            </tr>
            <tr>
              <th scope="row">Base jurídica</th>
              <td>
                La ejecución de las condiciones de uso para la cuenta; tu <strong>consentimiento explícito</strong> para
                los datos relativos a la salud (peso, medidas, pliegues, alimentación) y para compartirlos con un
                profesional.
              </td>
            </tr>
            <tr>
              <th scope="row">Destinatarios</th>
              <td>
                Nadie, salvo los profesionales a los que tú des permiso y los proveedores que alojan Pulso en la UE.
                No vendemos tus datos ni los usamos para publicidad.
              </td>
            </tr>
            <tr>
              <th scope="row">Derechos</th>
              <td>
                Acceso, rectificación, supresión, oposición, limitación, portabilidad y retirar tu consentimiento cuando
                quieras. Puedes borrar tu cuenta desde <em>Ajustes</em>.
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section aria-labelledby="datos">
        <h2 id="datos">1. Qué datos tratamos</h2>
        <ul>
          <li>Identificación y cuenta: nombre, email, contraseña (cifrada) y la confirmación de que eres mayor de 18 años.</li>
          <li>Entrenamiento: rutinas, entrenos, series, pesos, repeticiones, RPE y descansos.</li>
          <li>Actividades: tipo, duración, distancia y, si usas el GPS, el recorrido.</li>
          <li>Nutrición: comidas, alimentos, objetivos y cumplimiento del plan.</li>
          <li>Cuerpo: peso, perímetros, % graso y pliegues cutáneos.</li>
          <li>Relación con profesionales: vínculos, permisos que das y su historial, y el registro de cada acceso a tus datos.</li>
        </ul>
        <p>
          El peso, las medidas, los pliegues y la alimentación orientada a objetivos son <strong>datos relativos a la
          salud</strong> (art. 9 RGPD). Solo los tratamos con tu consentimiento explícito, separado de la aceptación de
          las condiciones, y puedes retirarlo con la misma facilidad con que lo diste.
        </p>
      </section>

      <section aria-labelledby="finalidad">
        <h2 id="finalidad">2. Para qué y con qué base</h2>
        <ul>
          <li>Prestarte el servicio de Pulso (cuenta, registro y resúmenes): ejecución de las condiciones (art. 6.1.b RGPD).</li>
          <li>Tratar tus datos de salud para mostrarte tu evolución: consentimiento explícito (art. 9.2.a RGPD).</li>
          <li>Compartir bloques de datos con un profesional: tu consentimiento explícito, bloque a bloque, desde <em>Ajustes › Mis profesionales</em>.</li>
          <li>Seguridad de la app y prevención de abusos: interés legítimo (art. 6.1.f RGPD), sin datos de salud en los registros técnicos.</li>
        </ul>
        <p>
          Pulso es una herramienta de bienestar y rendimiento deportivo, sin finalidad médica. {WELLNESS_NOTICE}
        </p>
      </section>

      <section aria-labelledby="profesionales">
        <h2 id="profesionales">3. Si trabajas con un profesional</h2>
        <p>
          Cuando aceptas la invitación de un entrenador/a o dietista-nutricionista, empieza <strong>sin ver nada</strong>.
          Tú eliges qué bloques comparte (entrenamiento, nutrición, cuerpo, actividades) y si puede asignarte rutinas o
          tu plan de comidas. Ves cada vez que accede a tus datos y puedes retirar los permisos o terminar el vínculo
          cuando quieras.
        </p>
        <p>
          Para los datos que compartes con él, <strong>el profesional es el responsable</strong> del tratamiento para
          prestarte su servicio, y Pulso actúa como <strong>encargado</strong> por su cuenta, con un{" "}
          <Link href="/legal/profesionales">contrato de encargo</Link>. Lo mismo ocurre con sus notas privadas y las
          mediciones que te haga en consulta: son parte de su historia profesional.
        </p>
      </section>

      <section aria-labelledby="conservacion">
        <h2 id="conservacion">4. Cuánto tiempo los conservamos</h2>
        <p>
          Mientras tengas la cuenta. Si la borras, eliminamos en ese momento tu cuenta y todos tus datos, salvo:
        </p>
        <ul>
          <li>
            Las <strong>notas privadas</strong> y las <strong>mediciones en consulta</strong> que haya registrado un
            profesional con el que estuviste vinculado: son del profesional, que puede tener la obligación legal de
            conservarlas (por ejemplo, la historia clínica de un dietista-nutricionista). Se guardan bloqueadas, sin
            relación con tu cuenta, con el nombre que tenías, y solo ese profesional puede consultarlas o eliminarlas.
          </li>
          <li>Las copias de seguridad, que se sobrescriben automáticamente en un plazo máximo de [plazo pendiente].</li>
        </ul>
      </section>

      <section aria-labelledby="destinatarios">
        <h2 id="destinatarios">5. Proveedores y ubicación</h2>
        <ul>
          <li>Supabase (base de datos y autenticación), región de Fráncfort (UE).</li>
          <li>Vercel (alojamiento de la app), funciones en Fráncfort (UE).</li>
          <li>[Proveedor de email pendiente] para los emails de la cuenta.</li>
        </ul>
        <p>
          Todos actúan como encargados con contrato. Si alguno tratara datos fuera del Espacio Económico Europeo, se
          haría con las garantías del capítulo V del RGPD (Marco de Privacidad de Datos UE-EE. UU. o cláusulas
          contractuales tipo).
        </p>
      </section>

      <section aria-labelledby="derechos">
        <h2 id="derechos">6. Tus derechos</h2>
        <p>
          Escríbenos a {OWNER.email} para ejercer tus derechos de acceso, rectificación, supresión, oposición,
          limitación y portabilidad. Te responderemos en el plazo de un mes. Puedes retirar tus consentimientos en{" "}
          <em>Ajustes</em> y borrar tu cuenta tú mismo. Si no estás conforme, puedes reclamar ante la Agencia Española
          de Protección de Datos (aepd.es).
        </p>
      </section>

      <section aria-labelledby="menores">
        <h2 id="menores">7. Menores</h2>
        <p>Pulso solo está disponible para mayores de 18 años.</p>
      </section>

      <section aria-labelledby="seguridad">
        <h2 id="seguridad">8. Seguridad</h2>
        <p>
          Cifrado en tránsito y en reposo, permisos comprobados en la propia base de datos, verificación en dos pasos
          obligatoria para profesionales y registro de accesos visible para ti. En este dispositivo no guardamos tus
          datos de salud, salvo el borrador temporal de un entreno en curso.
        </p>
      </section>
    </>
  );
}

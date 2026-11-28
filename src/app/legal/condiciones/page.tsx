import type { Metadata } from "next";
import Link from "next/link";
import { DocMeta } from "@/components/legal/doc-meta";
import { OWNER, WELLNESS_NOTICE } from "@/lib/legal";

export const metadata: Metadata = { title: "Condiciones de uso" };

// Borrador basado en docs/06. PENDIENTE: revisión jurídica, aviso legal (LSSI) y datos del titular.
export default function CondicionesPage() {
  return (
    <>
      <h1>Condiciones de uso</h1>
      <DocMeta />

      <section aria-labelledby="titular">
        <h2 id="titular">1. Quién presta el servicio</h2>
        <p>
          Pulso es un servicio de {OWNER.name} ({OWNER.taxId}), con domicilio en {OWNER.address}. Contacto:{" "}
          {OWNER.email}.
        </p>
      </section>

      <section aria-labelledby="servicio">
        <h2 id="servicio">2. Qué es Pulso</h2>
        <p>
          Una app para registrar tus entrenos, actividades, comidas y medidas, sola o con tu entrenador/a o
          dietista-nutricionista. Su finalidad es el <strong>bienestar y el rendimiento deportivo</strong>.
        </p>
        <p>
          <strong>Pulso no es un producto sanitario</strong> ni ofrece diagnósticos o tratamientos. {WELLNESS_NOTICE}
        </p>
      </section>

      <section aria-labelledby="cuenta">
        <h2 id="cuenta">3. Tu cuenta</h2>
        <ul>
          <li>Debes ser mayor de 18 años.</li>
          <li>Eres responsable de que tus datos sean ciertos y de guardar tu contraseña en secreto.</li>
          <li>Puedes borrar tu cuenta cuando quieras desde <em>Ajustes</em>.</li>
        </ul>
      </section>

      <section aria-labelledby="uso">
        <h2 id="uso">4. Uso correcto</h2>
        <p>
          No puedes usar Pulso para fines ilícitos, acceder a datos de otras personas sin permiso, intentar saltarte
          las medidas de seguridad ni registrar datos de terceros sin su consentimiento.
        </p>
      </section>

      <section aria-labelledby="profesionales">
        <h2 id="profesionales">5. Profesionales</h2>
        <p>
          Si trabajas con un profesional a través de Pulso, la relación es entre tú y él: sus pautas, rutinas y planes
          son responsabilidad suya. Pulso solo ofrece la herramienta. Los profesionales aceptan además el{" "}
          <Link href="/legal/profesionales">contrato de encargo del tratamiento</Link> y declaran tener la cualificación
          necesaria para su actividad.
        </p>
      </section>

      <section aria-labelledby="responsabilidad">
        <h2 id="responsabilidad">6. Responsabilidad</h2>
        <p>
          Hacemos lo posible para que Pulso funcione bien y de forma segura, pero puede haber interrupciones o errores.
          Los cálculos (volumen, 1RM estimado, kcal, adherencia) son orientativos. Pulso no responde de las decisiones
          de entrenamiento o alimentación que tomes a partir de ellos, sin perjuicio de tus derechos como consumidor.
        </p>
      </section>

      <section aria-labelledby="precio">
        <h2 id="precio">7. Precio</h2>
        <p>Para los clientes, Pulso es gratuito durante el piloto. Si eso cambia, te avisaremos antes.</p>
      </section>

      <section aria-labelledby="cambios">
        <h2 id="cambios">8. Cambios y baja</h2>
        <p>
          Si cambiamos estas condiciones te avisaremos en la app con antelación. Puedes dejar de usar Pulso y borrar tu
          cuenta en cualquier momento. Podemos suspender cuentas que incumplan estas condiciones.
        </p>
      </section>

      <section aria-labelledby="ley">
        <h2 id="ley">9. Ley aplicable</h2>
        <p>
          Se aplica la ley española. Si eres consumidor, podrás acudir a los tribunales de tu domicilio.
        </p>
      </section>
    </>
  );
}

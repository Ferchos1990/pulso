import type { Metadata } from "next";
import Link from "next/link";
import { DPA_VERSION } from "@/lib/logic/linking";

export const metadata: Metadata = { title: "Contrato de encargo del tratamiento" };

// Texto base (docs/06 · Contenido mínimo del contrato de encargo, art. 28.3 RGPD).
// PENDIENTE: revisión jurídica de Fernando antes de que se den de alta profesionales reales.
// Si cambia el contenido, sube DPA_VERSION (src/lib/logic/linking.ts) para pedir una nueva aceptación.
export default function ContratoEncargoPage() {
  return (
    <main className="mx-auto max-w-160 px-4 pt-[calc(16px+env(safe-area-inset-top))] pb-16">
      <Link href="/ajustes/profesional" className="inline-flex min-h-11 items-center text-[15px] font-semibold underline">
        Volver
      </Link>
      <h1 className="mt-2 font-heading text-[36px] leading-tight font-bold">Contrato de encargo del tratamiento</h1>
      <p className="mt-1 text-[15px] text-muted-foreground">Versión {DPA_VERSION} · art. 28 del RGPD</p>

      <div className="mt-6 flex flex-col gap-5 text-[15px] leading-relaxed [&_h2]:font-heading [&_h2]:text-[22px] [&_h2]:font-bold">
        <section>
          <h2>1. Partes y objeto</h2>
          <p>
            El profesional que acepta este contrato (entrenador/a o dietista-nutricionista) es el <strong>responsable</strong>{" "}
            del tratamiento de los datos de sus clientes. Pulso actúa como <strong>encargado</strong>: aloja y trata esos
            datos por cuenta del profesional para que pueda prestar su servicio de entrenamiento o nutrición.
          </p>
        </section>
        <section>
          <h2>2. Duración, naturaleza y finalidad</h2>
          <p>
            El encargo dura mientras el profesional tenga activado el modo profesional. El tratamiento consiste en
            almacenar, mostrar y organizar los datos que cada cliente decide compartir con el profesional, con la única
            finalidad de que este haga el seguimiento de su entrenamiento, nutrición y composición corporal.
          </p>
        </section>
        <section>
          <h2>3. Tipos de datos e interesados</h2>
          <p>
            Interesados: los clientes mayores de 18 años vinculados con el profesional. Datos: identificación (nombre),
            entrenamientos, actividades y recorridos, alimentación y adherencia al plan, y medidas corporales (peso,
            perímetros, % graso, pliegues). Algunos son <strong>datos relativos a la salud</strong> (categoría especial,
            art. 9 RGPD). El profesional solo accede a los bloques que cada cliente activa y el cliente puede retirarlos
            en cualquier momento.
          </p>
        </section>
        <section>
          <h2>4. Instrucciones</h2>
          <p>
            Pulso trata los datos únicamente siguiendo las instrucciones documentadas del profesional, que son las que
            resultan del uso de la app. Si una instrucción pudiera infringir la normativa, Pulso lo comunicará al
            profesional.
          </p>
        </section>
        <section>
          <h2>5. Confidencialidad</h2>
          <p>
            Las personas autorizadas por Pulso para tratar los datos se comprometen a mantener la confidencialidad. Por
            defecto, el equipo de Pulso no accede a datos de salud; solo lo haría para soporte técnico a petición del
            profesional o del cliente.
          </p>
        </section>
        <section>
          <h2>6. Seguridad (art. 32)</h2>
          <p>
            Cifrado en tránsito y en reposo, control de acceso en la propia base de datos (cada profesional solo ve lo
            que cada cliente comparte), verificación en dos pasos obligatoria para los profesionales, registro de cada
            acceso visible para el cliente y copias de seguridad.
          </p>
        </section>
        <section>
          <h2>7. Subencargados</h2>
          <p>
            Pulso usa a Supabase (base de datos y autenticación, región de Fráncfort, UE) y a Vercel (alojamiento de la
            app, funciones en Fráncfort, UE), además de un proveedor de envío de emails. Pulso avisará de cualquier
            cambio en esta lista para que el profesional pueda oponerse.
          </p>
        </section>
        <section>
          <h2>8. Asistencia al responsable</h2>
          <p>
            Pulso ayudará al profesional a atender los derechos de sus clientes (acceso, rectificación, supresión,
            portabilidad…), a cumplir sus obligaciones en caso de brecha de seguridad (avisándole sin dilación indebida)
            y, si fuera necesario, en evaluaciones de impacto.
          </p>
        </section>
        <section>
          <h2>9. Fin del encargo</h2>
          <p>
            Al terminar, Pulso suprimirá o devolverá los datos tratados por cuenta del profesional, salvo que la ley
            obligue a conservarlos. Las notas privadas y las mediciones de consulta del profesional se le podrán exportar.
          </p>
        </section>
        <section>
          <h2>10. Auditorías</h2>
          <p>
            Pulso pondrá a disposición del profesional la información necesaria para demostrar el cumplimiento de este
            contrato y permitirá las auditorías que razonablemente solicite.
          </p>
        </section>
        <section>
          <h2>11. Transferencias internacionales</h2>
          <p>
            Los datos se alojan en la UE. Si algún subencargado tratara datos fuera del Espacio Económico Europeo, se
            hará con las garantías del capítulo V del RGPD (decisión de adecuación o cláusulas contractuales tipo).
          </p>
        </section>
      </div>
    </main>
  );
}

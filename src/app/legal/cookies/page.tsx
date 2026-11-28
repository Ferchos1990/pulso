import type { Metadata } from "next";
import { DocMeta } from "@/components/legal/doc-meta";

export const metadata: Metadata = { title: "Política de cookies" };

// Borrador basado en docs/06: en el MVP solo hay cookies técnicas, sin analítica ni publicidad.
export default function CookiesPage() {
  return (
    <>
      <h1>Política de cookies</h1>
      <DocMeta />

      <section aria-labelledby="resumen">
        <h2 id="resumen">En pocas palabras</h2>
        <p>
          Pulso <strong>solo usa cookies técnicas</strong>, imprescindibles para que puedas iniciar sesión y usar la
          app. No usamos cookies de analítica, de publicidad ni de terceros, así que no necesitamos pedirte permiso para
          ellas (art. 22.2 LSSI).
        </p>
      </section>

      <section aria-labelledby="lista">
        <h2 id="lista">Qué guardamos en tu dispositivo</h2>
        <table>
          <thead>
            <tr>
              <th scope="col">Nombre</th>
              <th scope="col">Para qué</th>
              <th scope="col">Duración</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>sb-…-auth-token</td>
              <td>Mantener tu sesión iniciada de forma segura (Supabase Auth).</td>
              <td>Hasta que cierres sesión o caduque.</td>
            </tr>
            <tr>
              <td>Almacenamiento local (borrador de entreno)</td>
              <td>No perder el entreno en curso si se cierra la app. Se borra al terminarlo o descartarlo.</td>
              <td>Hasta terminar el entreno.</td>
            </tr>
            <tr>
              <td>Caché de la app (service worker)</td>
              <td>
                Abrir Pulso más rápido y mostrar una página &quot;Sin conexión&quot;. Solo guarda archivos de la app
                (código, iconos, tipografías), nunca tus datos.
              </td>
              <td>Hasta que se actualiza la app.</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section aria-labelledby="mapas">
        <h2 id="mapas">Mapas</h2>
        <p>
          Para dibujar el mapa de tus actividades, tu navegador descarga las teselas de OpenFreeMap. OpenFreeMap no
          instala cookies; como cualquier servidor web, recibe tu dirección IP para enviarte las imágenes del mapa.
        </p>
      </section>

      <section aria-labelledby="control">
        <h2 id="control">Cómo borrarlas</h2>
        <p>
          Al cerrar sesión se borra la cookie de sesión. También puedes borrar los datos del sitio desde los ajustes de
          tu navegador (en iPhone: <em>Ajustes › Safari › Avanzado › Datos de sitios web</em>).
        </p>
      </section>
    </>
  );
}

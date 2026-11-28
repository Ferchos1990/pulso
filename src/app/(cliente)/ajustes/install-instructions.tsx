"use client";

import { useSyncExternalStore } from "react";

type Mode = "installed" | "ios-safari" | "ios-other" | "other";

function detect(): Mode {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone || window.matchMedia("(display-mode: standalone)").matches) return "installed";
  const ua = nav.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && nav.maxTouchPoints > 1);
  if (!ios) return "other";
  // Chrome, Firefox, Edge… en iOS se identifican con CriOS, FxiOS, EdgiOS.
  return /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) ? "ios-other" : "ios-safari";
}

const subscribe = () => () => {};

/** Pasos para "Añadir a pantalla de inicio" en iPhone (Safari). */
export function InstallInstructions() {
  const mode = useSyncExternalStore<Mode | null>(subscribe, detect, () => null);

  if (mode === "installed") {
    return <p className="text-[15px]">Ya estás usando Pulso instalada en tu pantalla de inicio.</p>;
  }

  return (
    <div className="flex flex-col gap-3 text-[15px]">
      <p className="text-muted-foreground">
        Instala Pulso como una app: se abre a pantalla completa, con su icono, y el GPS funciona mejor al grabar
        actividades.
      </p>
      {mode === "ios-other" ? (
        <p className="rounded-xl bg-surface-2 p-3">
          En iPhone, abre esta página en <strong>Safari</strong> para poder instalarla.
        </p>
      ) : null}
      <ol className="flex list-decimal flex-col gap-2 pl-5">
        <li>
          Abre Pulso en <strong>Safari</strong>.
        </li>
        <li>
          Toca el botón <strong>Compartir</strong> <ShareIcon /> (abajo en el centro, o arriba a la derecha en
          iPad). Si no lo ves, toca primero <strong>···</strong>.
        </li>
        <li>
          Baja y elige <strong>Añadir a pantalla de inicio</strong>.
        </li>
        <li>
          Deja activado <strong>Abrir como app web</strong> y toca <strong>Añadir</strong>.
        </li>
      </ol>
      <p className="text-muted-foreground">
        En Android, abre el menú de Chrome y elige <strong>Instalar aplicación</strong>.
      </p>
    </div>
  );
}

function ShareIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-label="(un cuadrado con una flecha hacia arriba)"
      role="img"
      className="inline-block align-[-3px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3v12" />
      <path d="m8 7 4-4 4 4" />
      <path d="M8 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-2" />
    </svg>
  );
}

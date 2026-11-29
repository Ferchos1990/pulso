import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { requireProSession } from "@/lib/auth/pro";
import { formatKeyShort, madridToday } from "@/lib/logic/dates";
import { proKindLabel } from "@/lib/logic/linking";
import { LIGHT_ORDER } from "@/lib/logic/pro-dashboard";
import { formatFixed } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { LightBadge } from "./_components/light";
import { getClientOverview, getProClients, type ClientOverview } from "./_lib/data";
import { ListSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "Panel profesional" };

export default function ProHomePage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await connection();
  const { supabase, userId, profile } = await requireProSession();
  const clients = await getProClients(supabase, userId);

  return (
    <>
      <PageHeader
        title="Clientes"
        subtitle={[proKindLabel(profile.kind), profile.business_name].filter(Boolean).join(" · ")}
      />
      {clients.length ? (
        <>
          <p className="-mt-3 mb-4 text-[15px] text-muted-foreground">
            Solo ves lo que cada cliente comparte contigo. Abrir este panel queda en el registro de accesos de cada cliente.
          </p>
          <Suspense fallback={<p className="text-muted-foreground" role="status">Calculando el seguimiento…</p>}>
            <ClientList clients={clients} />
          </Suspense>
        </>
      ) : (
        <section className="rounded-[18px] border border-line bg-surface p-4">
          <h2 className="font-heading text-[22px] font-bold">Aún no tienes clientes vinculados</h2>
          <p className="mt-1 text-[15px] text-muted-foreground">
            Genera un código de invitación y envíaselo. Cuando lo introduzca en su app, aparecerá aquí.
          </p>
          <Link
            href="/pro/invitar"
            className="mt-3 inline-flex h-12 items-center rounded-xl bg-gym px-4 font-semibold text-on-accent hover:bg-gym/90"
          >
            Invitar clientes
          </Link>
        </section>
      )}
    </>
  );
}

async function ClientList({ clients }: { clients: Awaited<ReturnType<typeof getProClients>> }) {
  const { supabase } = await requireProSession();
  const today = madridToday();
  const overviews = await Promise.all(clients.map((c) => getClientOverview(supabase, c, today)));
  overviews.sort(
    (a, b) => LIGHT_ORDER[a.status.light] - LIGHT_ORDER[b.status.light] || a.name.localeCompare(b.name, "es"),
  );
  const alerts = overviews.filter((o) => o.status.alerts.length).length;

  return (
    <>
      {alerts ? (
        <p className="mb-3 rounded-xl border border-warn/40 bg-warn/10 px-3.5 py-3 text-[15px]" role="status">
          <b>{alerts === 1 ? "1 cliente necesita" : `${alerts} clientes necesitan`} revisión.</b>
        </p>
      ) : null}
      <div className="hidden grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))_24px] gap-3 px-4 pb-2 text-sm font-semibold text-muted-foreground lg:grid">
        <span>Cliente</span>
        <span>Plan de comidas</span>
        <span>Entrenos</span>
        <span>Último registro</span>
        <span>Peso</span>
        <span />
      </div>
      <ul className="flex flex-col gap-2">
        {overviews.map((o) => (
          <li key={o.clientId}>
            <ClientRow o={o} today={today} />
          </li>
        ))}
      </ul>
    </>
  );
}

function ClientRow({ o, today }: { o: ClientOverview; today: string }) {
  const { status } = o;
  const adh = o.adherence?.current;
  const trend = status.weightTrend;
  return (
    <Link
      href={`/pro/clientes/${o.clientId}`}
      className="block rounded-[18px] border border-line bg-surface p-4 hover:bg-surface-2"
    >
      <div className="grid gap-x-3 gap-y-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))_24px] lg:items-center">
        <div className="flex min-w-0 items-center gap-2 sm:col-span-2 lg:col-span-1">
          <div className="min-w-0">
            <div className="truncate font-heading text-[22px] leading-tight font-bold">{o.name}</div>
            <LightBadge light={status.light} />
          </div>
        </div>
        <Cell label="Plan de comidas">
          {o.adherence == null ? (
            <Muted>No comparte nutrición</Muted>
          ) : adh == null ? (
            <Muted>Sin comidas esta semana</Muted>
          ) : (
            <>
              <b className="tabular-nums" style={{ color: adh >= o.adherenceTarget ? "var(--food)" : "var(--warn)" }}>
                {adh} %
              </b>{" "}
              <span className="text-sm text-muted-foreground">esta semana · objetivo {o.adherenceTarget} %</span>
            </>
          )}
        </Cell>
        <Cell label="Entrenos">
          {o.workouts == null ? (
            <Muted>No comparte entrenamiento</Muted>
          ) : (
            <>
              <b className="tabular-nums">{o.workouts.current}</b>{" "}
              <span className="text-sm text-muted-foreground">esta semana · {o.workouts.last} la pasada</span>
            </>
          )}
        </Cell>
        <Cell label="Último registro">
          {status.light === "none" ? (
            <Muted>—</Muted>
          ) : o.lastRecord == null ? (
            <Muted>Ninguno</Muted>
          ) : (
            <span className="tabular-nums">{lastRecordLabel(o.lastRecord, status.daysSinceRecord, today)}</span>
          )}
        </Cell>
        <Cell label="Peso">
          {!o.perms.share_body ? (
            <Muted>No comparte cuerpo</Muted>
          ) : trend ? (
            <>
              <b className="tabular-nums">{formatFixed(trend.last.weight, 1)} kg</b>{" "}
              <span className="text-sm text-muted-foreground tabular-nums">
                {trend.weeklyKg > 0 ? "+" : trend.weeklyKg < 0 ? "−" : ""}
                {formatFixed(Math.abs(trend.weeklyKg), 1)} kg/semana
              </span>
            </>
          ) : (
            <Muted>Sin tendencia</Muted>
          )}
        </Cell>
        <ChevronRight className="hidden size-5 text-muted-foreground lg:block" aria-hidden />
      </div>
      {status.alerts.length ? (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Alertas">
          {status.alerts.map((a) => (
            <li key={a.kind} className="rounded-full bg-warn/12 px-2.5 py-1 text-sm font-semibold text-warn">
              {a.text}
            </li>
          ))}
        </ul>
      ) : null}
    </Link>
  );
}

function lastRecordLabel(day: string, diff: number | null, today: string) {
  if (day >= today || diff === 0) return "Hoy";
  if (diff === 1) return "Ayer";
  if (diff != null && diff < 7) return `Hace ${diff} días`;
  return formatKeyShort(day);
}

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 text-[15px]">
      <div className="text-[13px] font-semibold text-muted-foreground lg:sr-only">{label}</div>
      <div className={cn("min-w-0")}>{children}</div>
    </div>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <span className="text-sm text-muted-foreground">{children}</span>;
}

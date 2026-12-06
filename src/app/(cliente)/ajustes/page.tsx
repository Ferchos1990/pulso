import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth/session";
import Link from "next/link";
import { LEGAL_DOCS, WELLNESS_NOTICE } from "@/lib/legal";
import { DeleteAccount } from "./delete-account";
import { GoalPush } from "./goal-push";
import { SignOutForm } from "./sign-out";
import { InstallInstructions } from "./install-instructions";
import { getFoodCatalog, getNutritionContext } from "../comida/data";
import { madridToday } from "@/lib/logic/dates";
import { getTrainingSettings } from "../entrenar/data";
import { NameForm } from "./name-form";
import { ImportV1 } from "./import-v1";
import { ProModeSummary } from "./profesional/summary";
import { MyProfessionals } from "./profesionales/my-professionals";
import { GoalsForm, MealPlanEditor } from "./nutrition-settings";
import { TrainingSettingsForm } from "./training-settings";
import { BlockSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "Ajustes" };

export default function AjustesPage() {
  return (
    <>
      <PageHeader title="Ajustes" />
      <div className="flex flex-col gap-4">
        <Section title="Perfil">
          <Suspense fallback={<BlockSkeleton />}>
            <Profile />
          </Suspense>
        </Section>

        <Section title="Objetivos diarios" id="objetivos">
          <Suspense fallback={<BlockSkeleton />}>
            <Goals />
          </Suspense>
        </Section>

        <Section title="Plan por comidas" id="plan">
          <Suspense fallback={<BlockSkeleton />}>
            <Plan />
          </Suspense>
        </Section>

        <Section title="Alimentos" id="alimentos">
          <p className="text-[15px] text-muted-foreground">
            Consulta los valores por 100 g de cada alimento y crea, edita o borra los tuyos.
          </p>
          <Link
            href="/comida/alimentos"
            className="mt-3 inline-flex h-12 w-full items-center justify-center rounded-xl border border-line text-base font-semibold hover:bg-surface-2"
          >
            Abrir alimentos
          </Link>
        </Section>

        <Section title="Metas" id="metas">
          <p className="text-[15px] text-muted-foreground">
            Tus metas del año (entrenos, distancia, fuerza, cuerpo y nutrición) y la revisión anual.
          </p>
          <Link
            href="/metas"
            className="mt-3 mb-4 inline-flex h-12 w-full items-center justify-center rounded-xl border border-line text-base font-semibold hover:bg-surface-2"
          >
            Abrir metas
          </Link>
          <Suspense fallback={<BlockSkeleton />}>
            <GoalPushLoader />
          </Suspense>
        </Section>

        <Section title="Entrenamiento" id="entrenamiento">
          <Suspense fallback={<BlockSkeleton />}>
            <Training />
          </Suspense>
        </Section>

        <Section title="Mis profesionales" id="profesionales">
          <Suspense fallback={<BlockSkeleton />}>
            <MyProfessionals />
          </Suspense>
        </Section>

        <Section title="Modo profesional" id="modo-profesional">
          <Suspense fallback={<BlockSkeleton />}>
            <ProModeSummary />
          </Suspense>
        </Section>

        <Section title="Importar desde Pulso v1" id="importar">
          <ImportV1 />
        </Section>

        <Section title="Instalar en tu iPhone" id="instalar">
          <InstallInstructions />
        </Section>

        <Section title="Información legal" id="legal">
          {/* Aviso permanente (docs/06): siempre visible, no se puede cerrar. */}
          <p role="note" className="rounded-xl bg-surface-2 p-3 text-[15px]">
            {WELLNESS_NOTICE}
          </p>
          <ul className="mt-3 flex flex-col">
            {LEGAL_DOCS.map((d) => (
              <li key={d.href}>
                <Link href={d.href} className="inline-flex min-h-11 items-center text-[15px] underline underline-offset-4">
                  {d.title}
                </Link>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Sesión">
          <SignOutForm />
        </Section>

        <Section title="Borrar mi cuenta">
          <DeleteAccount />
        </Section>
      </div>
    </>
  );
}

function Section({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  const headingId = `s-${(id ?? title).normalize("NFD").replace(/[^\w]+/g, "-").toLowerCase()}`;
  return (
    <section
      id={id}
      className="scroll-mt-4 rounded-[18px] border border-line bg-surface p-4"
      aria-labelledby={headingId}
    >
      <h2 id={headingId} className="mb-3 font-heading text-[22px] font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

async function Profile() {
  const { supabase, userId, email } = await requireUser();
  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", userId)
    .single();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="text-[15px] font-semibold">Email</span>
        <span className="break-all text-muted-foreground">{email}</span>
      </div>
      <NameForm initialName={profile?.display_name ?? ""} />
    </div>
  );
}

async function Goals() {
  const { supabase, userId } = await requireUser();
  const ctx = await getNutritionContext(supabase, userId);
  return <GoalsForm goals={ctx.goals} />;
}

async function Plan() {
  const { supabase, userId } = await requireUser();
  const [ctx, catalog] = await Promise.all([getNutritionContext(supabase, userId), getFoodCatalog(supabase, userId, madridToday())]);
  return <MealPlanEditor goals={ctx.goals} plan={ctx.plan} foods={catalog.foods} />;
}

async function GoalPushLoader() {
  const { supabase, userId } = await requireUser();
  const { data } = await supabase.from("user_settings").select("goal_push").eq("user_id", userId).maybeSingle();
  return <GoalPush serverOn={!!data?.goal_push} />;
}

async function Training() {
  const { supabase, userId } = await requireUser();
  const s = await getTrainingSettings(supabase, userId);
  return <TrainingSettingsForm bell={s.bell} restDefault={s.restDefault} />;
}

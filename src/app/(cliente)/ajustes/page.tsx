import type { Metadata } from "next";
import { Suspense } from "react";
import { signOut } from "@/app/(auth)/actions";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { DeleteAccount } from "./delete-account";
import { getNutritionContext } from "../comida/data";
import { getTrainingSettings } from "../entrenar/data";
import { NameForm } from "./name-form";
import { ImportV1 } from "./import-v1";
import { ProModeSummary } from "./profesional/summary";
import { MyProfessionals } from "./profesionales/my-professionals";
import { GoalsForm, MealPlanEditor } from "./nutrition-settings";
import { TrainingSettingsForm } from "./training-settings";

export const metadata: Metadata = { title: "Ajustes" };

export default function AjustesPage() {
  return (
    <>
      <PageHeader title="Ajustes" />
      <div className="flex flex-col gap-4">
        <Section title="Perfil">
          <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
            <Profile />
          </Suspense>
        </Section>

        <Section title="Objetivos diarios" id="objetivos">
          <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
            <Goals />
          </Suspense>
        </Section>

        <Section title="Plan por comidas" id="plan">
          <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
            <Plan />
          </Suspense>
        </Section>

        <Section title="Entrenamiento" id="entrenamiento">
          <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
            <Training />
          </Suspense>
        </Section>

        <Section title="Mis profesionales" id="profesionales">
          <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
            <MyProfessionals />
          </Suspense>
        </Section>

        <Section title="Modo profesional" id="modo-profesional">
          <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
            <ProModeSummary />
          </Suspense>
        </Section>

        <Section title="Importar desde Pulso v1" id="importar">
          <ImportV1 />
        </Section>

        <Section title="Sesión">
          <form action={signOut}>
            <Button type="submit" variant="outline" className="h-12 w-full rounded-xl text-base font-semibold">
              Cerrar sesión
            </Button>
          </form>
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
  const ctx = await getNutritionContext(supabase, userId);
  return <MealPlanEditor goals={ctx.goals} plan={ctx.plan} />;
}

async function Training() {
  const { supabase, userId } = await requireUser();
  const s = await getTrainingSettings(supabase, userId);
  return <TrainingSettingsForm bell={s.bell} restDefault={s.restDefault} />;
}

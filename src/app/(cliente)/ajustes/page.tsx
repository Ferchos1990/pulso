import type { Metadata } from "next";
import { Suspense } from "react";
import { signOut } from "@/app/(auth)/actions";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { DeleteAccount } from "./delete-account";
import { NameForm } from "./name-form";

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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[18px] border border-line bg-surface p-4" aria-labelledby={`s-${title}`}>
      <h2 id={`s-${title}`} className="mb-3 font-heading text-[22px] font-bold">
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

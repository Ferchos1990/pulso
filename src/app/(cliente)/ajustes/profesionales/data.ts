import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { pickPermissions, type Permissions } from "@/lib/logic/linking";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type MyProfessional = {
  linkId: string;
  proId: string;
  name: string;
  businessName: string | null;
  kind: string | null;
  licenseNumber: string | null;
  qualifications: string | null;
  active: boolean;
  permissions: Permissions;
  createdAt: string;
  revokedAt: string | null;
};

/** Profesionales del cliente (activos primero), también los vínculos terminados. */
export async function getMyProfessionals(supabase: Supabase): Promise<MyProfessional[]> {
  const { data } = await supabase.rpc("my_professionals");
  return (data ?? []).map((r) => ({
    linkId: r.link_id,
    proId: r.pro_id,
    name: r.display_name,
    businessName: r.business_name,
    kind: r.kind,
    licenseNumber: r.license_number,
    qualifications: r.qualifications,
    active: r.status === "active",
    permissions: pickPermissions(r),
    createdAt: r.created_at,
    revokedAt: r.revoked_at,
  }));
}

import { createClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env";

export type DbHealth =
  | { state: "not_configured" }
  | { state: "ok"; plans: { code: string; name: string; price_fcfa: number }[] }
  | { state: "error"; message: string };

/** Vérifie que l'application joint la base : lit les forfaits (lisibles publiquement). */
export async function checkDatabase(): Promise<DbHealth> {
  const env = serverEnv();
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return { state: "not_configured" };
  }
  const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
  });
  const { data, error } = await supabase.from("plans").select("code, name, price_fcfa").order("sort_order");
  if (error) return { state: "error", message: error.message };
  return { state: "ok", plans: data ?? [] };
}

import { z } from "zod";

/**
 * Variables d'environnement côté serveur, validées.
 * Les valeurs vivent dans .env.local (jamais dans le dépôt). Voir .env.example.
 */
const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  DAILY_SPEND_CAP_USD: z.coerce.number().nonnegative().default(5),
});

export type ServerEnv = z.infer<typeof schema>;

export function serverEnv(source: Record<string, string | undefined> = process.env): ServerEnv {
  const empty = Object.fromEntries(Object.entries(source).map(([k, v]) => [k, v === "" ? undefined : v]));
  return schema.parse(empty);
}

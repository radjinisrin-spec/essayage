import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, resetDatabase, TEST_DB_URL } from "./helpers";

// Ces tests ont besoin d'un Postgres local (voir README). Sans TEST_DATABASE_URL, ils sont ignorés.
const d = TEST_DB_URL ? describe : describe.skip;

d("schéma de base de données", () => {
  let pool: Pool;
  const alice = randomUUID();
  const bob = randomUUID();
  const admin = randomUUID();
  const svc = { role: "service_role" } as const;
  const A = { role: "authenticated", sub: alice } as const;
  const B = { role: "authenticated", sub: bob } as const;

  beforeAll(async () => {
    await resetDatabase(TEST_DB_URL!);
    pool = new Pool({ connectionString: TEST_DB_URL, max: 20 });
    await as(pool, svc, async (c) => {
      for (const id of [alice, bob, admin]) {
        await c.query("insert into auth.users (id) values ($1)", [id]);
      }
      await c.query("update profiles set role = 'admin' where id = $1", [admin]);
    });
  });

  afterAll(async () => {
    await pool?.end();
  });

  it("crée les 3 forfaits avec les valeurs du brief", async () => {
    const { rows } = await as(pool, { role: "anon" }, (c) =>
      c.query(
        "select code, price_fcfa, max_garments, monthly_tryon_quota, tries_per_client from plans order by sort_order",
      ),
    );
    expect(rows).toEqual([
      { code: "starter", price_fcfa: 9900, max_garments: 8, monthly_tryon_quota: 60, tries_per_client: 2 },
      { code: "pro", price_fcfa: 15000, max_garments: 15, monthly_tryon_quota: 120, tries_per_client: 3 },
      { code: "business", price_fcfa: 20000, max_garments: 30, monthly_tryon_quota: 220, tries_per_client: 3 },
    ]);
    expect(rows[0].price_fcfa).toBeLessThanOrEqual(10000);
  });

  it("crée un profil automatiquement à l'inscription", async () => {
    const { rows } = await as(pool, A, (c) => c.query("select id, role from profiles"));
    expect(rows).toEqual([{ id: alice, role: "creator" }]);
  });

  it("un créateur ne peut pas se donner le rôle admin", async () => {
    await expect(
      as(pool, A, (c) => c.query("update profiles set role = 'admin' where id = $1", [alice])),
    ).rejects.toThrow(/role_change_forbidden/);
  });

  it("un créateur ne peut pas s'activer un abonnement lui-même", async () => {
    await expect(
      as(pool, A, (c) =>
        c.query(
          "insert into subscriptions (creator_id, plan_code, status, starts_at, ends_at) values ($1,'pro','active',now(),now()+interval '30 days')",
          [alice],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
    // Une demande "pending" est autorisée
    await as(pool, A, (c) =>
      c.query("insert into subscriptions (creator_id, plan_code, payment_reference) values ($1,'starter','MM-123')", [
        alice,
      ]),
    );
  });

  it("sans abonnement actif, impossible de créer un modèle", async () => {
    await expect(
      as(pool, A, (c) => c.query("insert into garments (creator_id, name) values ($1, 'Robe')", [alice])),
    ).rejects.toThrow(/garment_limit_reached/);
  });

  it("l'administratrice active l'abonnement ; la limite de modèles du forfait s'applique", async () => {
    await as(pool, { role: "authenticated", sub: admin }, (c) =>
      c.query(
        "update subscriptions set status='active', starts_at=now()-interval '1 minute', ends_at=now()+interval '30 days', validated_by=$1 where creator_id=$2",
        [admin, alice],
      ),
    );
    await as(pool, A, async (c) => {
      for (let i = 0; i < 8; i++)
        await c.query("insert into garments (creator_id, name) values ($1, $2)", [alice, `Modèle ${i}`]);
    });
    await expect(
      as(pool, A, (c) => c.query("insert into garments (creator_id, name) values ($1, 'Neuvième')", [alice])),
    ).rejects.toThrow(/garment_limit_reached/);
  });

  it("isolation : Bob ne voit ni ne modifie les données d'Alice", async () => {
    const seen = await as(pool, B, (c) => c.query("select count(*)::int n from garments"));
    expect(seen.rows[0].n).toBe(0);
    const upd = await as(pool, B, (c) => c.query("update garments set name = 'piraté' where creator_id = $1", [alice]));
    expect(upd.rowCount).toBe(0);
    const subs = await as(pool, B, (c) => c.query("select count(*)::int n from subscriptions"));
    expect(subs.rows[0].n).toBe(0);
    await expect(
      as(pool, B, (c) => c.query("insert into garments (creator_id, name) values ($1, 'x')", [alice])),
    ).rejects.toThrow();
  });

  it("les données des clientes ne sont pas accessibles sans le serveur", async () => {
    for (const who of [{ role: "anon" } as const, A]) {
      const r = await as(pool, who, (c) => c.query("select count(*)::int n from tryon_sessions"));
      expect(r.rows[0].n).toBe(0);
    }
    await expect(as(pool, { role: "anon" }, (c) => c.query("select count(*) from garments"))).resolves.toBeTruthy();
    const r = await as(pool, { role: "anon" }, (c) => c.query("select count(*)::int n from garments"));
    expect(r.rows[0].n).toBe(0);
  });

  it("un créateur ne peut pas appeler la réservation d'essayage", async () => {
    await expect(
      as(pool, A, (c) => c.query("select reserve_tryon($1, $2)", [randomUUID(), randomUUID()])),
    ).rejects.toThrow(/permission denied/);
  });

  describe("réservation atomique des essayages", () => {
    let linkId: string;
    let garments: string[];

    async function newSession() {
      return as(pool, svc, async (c) => {
        const r = await c.query("insert into tryon_sessions (share_link_id, cookie_id) values ($1, $2) returning id", [
          linkId,
          randomUUID(),
        ]);
        return r.rows[0].id as string;
      });
    }
    const reserve = (s: string, g: string) =>
      as(pool, svc, (c) => c.query("select reserve_tryon($1, $2) id", [s, g]).then((r) => r.rows[0].id as string));

    beforeAll(async () => {
      await as(pool, svc, async (c) => {
        await c.query("update garments set status = 'published' where creator_id = $1", [alice]);
        const g = await c.query("select id from garments where creator_id = $1 order by name", [alice]);
        garments = g.rows.map((r) => r.id);
        const l = await c.query(
          "insert into share_links (creator_id, slug) values ($1, 'atelier-alice') returning id",
          [alice],
        );
        linkId = l.rows[0].id;
      });
    });

    it("limite à 2 essais par cliente (Starter), un seul par modèle", async () => {
      const s = await newSession();
      await reserve(s, garments[0]);
      await expect(reserve(s, garments[0])).rejects.toThrow(/already_tried_garment/);
      await reserve(s, garments[1]);
      await expect(reserve(s, garments[2])).rejects.toThrow(/client_tries_exhausted/);
    });

    it("un essai raté pour raison technique ne compte pas", async () => {
      const s = await newSession();
      const t1 = await reserve(s, garments[0]);
      await as(pool, svc, (c) => c.query("select release_tryon($1, 'timeout')", [t1]));
      await as(pool, svc, (c) => c.query("select release_tryon($1, 'timeout')", [t1])); // idempotent
      await reserve(s, garments[0]); // de nouveau possible
      await reserve(s, garments[1]);
      const r = await as(pool, svc, (c) => c.query("select tries_used from tryon_sessions where id = $1", [s]));
      expect(r.rows[0].tries_used).toBe(2);
    });

    it("20 requêtes simultanées d'une même cliente : jamais plus de 2 essais", async () => {
      const s = await newSession();
      const results = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => reserve(s, garments[i % 8])));
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    });

    it("quota mensuel du créateur jamais dépassé, même en parallèle", async () => {
      const used = await as(pool, svc, (c) => c.query("select used, quota from monthly_quota_status($1)", [alice]));
      const remaining = used.rows[0].quota - used.rows[0].used; // 60 - déjà utilisés
      const sessions = await Promise.all(Array.from({ length: remaining + 15 }, () => newSession()));
      const results = await Promise.allSettled(sessions.map((s) => reserve(s, garments[3])));
      const ok = results.filter((r) => r.status === "fulfilled").length;
      expect(ok).toBe(remaining);
      const rejected = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
      expect(rejected.every((r) => /quota_exhausted/.test(String(r.reason)))).toBe(true);
      const after = await as(pool, svc, (c) => c.query("select used, quota from monthly_quota_status($1)", [alice]));
      expect(after.rows[0].used).toBe(after.rows[0].quota);
    });

    it("refuse un modèle non publié ou d'un autre créateur", async () => {
      const s = await newSession();
      await expect(reserve(s, randomUUID())).rejects.toThrow(/garment_unavailable/);
    });
  });
});

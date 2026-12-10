import { Suspense } from "react";
import { connection } from "next/server";
import { formatFcfa } from "@/lib/format";
import { checkDatabase } from "@/lib/supabase/health";

// Page de test de la phase 0 : vérifie que l'application démarre et joint la base.
export default function Home() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 py-10">
      <h1 className="text-2xl font-semibold">Essayage virtuel</h1>
      <p className="mt-2 text-stone-600">Page de test — phase 0. L&apos;application fonctionne.</p>
      <section className="mt-8 rounded-xl border border-stone-200 bg-white p-4">
        <h2 className="font-medium">Connexion à la base de données</h2>
        <Suspense fallback={<p className="mt-2 text-stone-500">Vérification…</p>}>
          <DbStatus />
        </Suspense>
      </section>
    </main>
  );
}

async function DbStatus() {
  await connection(); // vérification à chaque visite, pas au moment de la construction
  const health = await checkDatabase();
  if (health.state === "not_configured") {
    return (
      <p className="mt-2 text-amber-700">
        Base non configurée : renseignez les variables Supabase dans <code>.env.local</code>.
      </p>
    );
  }
  if (health.state === "error") {
    return <p className="mt-2 text-red-700">Erreur de connexion : {health.message}</p>;
  }
  return (
    <div className="mt-2">
      <p className="text-green-700">Connectée ✓ — forfaits trouvés :</p>
      <ul className="mt-2 space-y-1">
        {health.plans.map((p) => (
          <li key={p.code} className="flex justify-between">
            <span>{p.name}</span>
            <span className="font-medium">{formatFcfa(p.price_fcfa)} / mois</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

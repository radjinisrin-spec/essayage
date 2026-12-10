# Essayage virtuel — SaaS pour créateurs de mode

Un créateur numérise ses modèles et envoie à ses clientes un lien d'essayage virtuel.
La cliente se voit avec le modèle, valide, et la demande de commande arrive chez le créateur.

Le cahier des charges complet est dans [`docs/BRIEF_CLAUDE_CODE.md`](docs/BRIEF_CLAUDE_CODE.md).
Le journal des phases et des décisions est dans [`docs/AVANCEMENT.md`](docs/AVANCEMENT.md).

## Outils utilisés

- **Next.js 16** (React, TypeScript) + **Tailwind CSS** : l'application web, pensée mobile d'abord.
- **Supabase** : base de données PostgreSQL, comptes, stockage privé des images.
- **Vitest** : tests automatiques.

## Lancer en local

Prérequis : Node.js 22 ou plus récent.

```bash
npm install
cp .env.example .env.local   # puis remplir les valeurs
npm run dev                  # ouvre http://localhost:3000
```

Sans les variables Supabase, la page d'accueil s'affiche et indique « Base non configurée ».

## Base de données

- Les migrations (création des tables, sécurité RLS, fonctions) sont dans `supabase/migrations/`.
- Les forfaits de départ sont dans `supabase/seed.sql` (modifiables ensuite en base).
- Pour appliquer sur un projet Supabase : `npx supabase link` puis `npx supabase db push`,
  puis exécuter `supabase/seed.sql` dans l'éditeur SQL de Supabase.

## Tests

```bash
npm test             # tests unitaires
npm run lint         # vérification du code
npm run typecheck    # vérification des types
```

Les tests de base de données (sécurité entre créateurs, quota atomique) ont besoin d'un
PostgreSQL local vide, dédié aux tests (il est **entièrement effacé** à chaque lancement) :

```bash
TEST_DATABASE_URL=postgresql://user:motdepasse@localhost:5432/essai_test npm test
```

## Banc d'essai des moteurs d'IA (phase 1)

Voir [`scripts/engine-test/README.md`](scripts/engine-test/README.md).

## Règles

- Aucune clé secrète dans le dépôt : tout passe par `.env.local` (ignoré par Git).
- Les photos de test de personnes réelles (`test-cases/`) et les rapports (`engine-reports/`) ne sont jamais committés.

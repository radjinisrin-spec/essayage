# Journal d'avancement

## Phase 0 — Mise en place ✅ (10/12/2026)

**Ce qui marche**
- Application Next.js 16 + TypeScript + Tailwind ; page d'accueil de test qui vérifie la connexion à la base.
- Schéma de base complet (`supabase/migrations/`) : toutes les tables du brief, **RLS activée partout**,
  buckets de stockage privés, forfaits Starter / Pro / Business en base (`supabase/seed.sql`).
- Règles critiques déjà dans la base, testées automatiquement sur un PostgreSQL local :
  - un créateur ne voit ni ne modifie les données d'un autre ; il ne peut ni se donner le rôle admin, ni activer son abonnement ;
  - limite de modèles selon le forfait ;
  - réservation d'essayage **atomique** : 2 essais par cliente (Starter), 1 par modèle, quota mensuel jamais dépassé
    même avec des dizaines de requêtes simultanées ; un essai raté pour raison technique est rendu.

**Ce qui reste** : brancher un vrai projet Supabase (la base n'a été testée que localement, sans Docker disponible ici).

## Phase 1 — Banc d'essai des moteurs 🟡 outil prêt, test réel en attente (10/12/2026)

**Ce qui marche**
- Interface unique `ImageProvider` (`src/lib/ai/`) + 3 moteurs réels + 1 moteur de simulation gratuit.
- Commande `npm run engine-test` : estimation gratuite par défaut ; appels réels seulement avec `--confirm`,
  plafond de dépense strict, une seule nouvelle tentative et uniquement si rien n'a été facturé.
- Rapport HTML mobile avec grille de notation, notation à l'aveugle, résumé par moteur et par tissu,
  recommandation automatique (moteur le moins cher au-delà de 80 % d'images utilisables).
- Démo gratuite : `npm run engine-test:samples && npm run engine-test -- --simulate-all`.

**Ce qui reste** : lancer le test réel avec de vraies photos et des clés d'API, puis la recommandation écrite.

### Vérification de la documentation officielle (10/12/2026)

| Fournisseur | Modèle retenu pour le test | Prix officiel | Données / entraînement |
|---|---|---|---|
| FASHN via fal | `fal-ai/fashn/tryon/v1.6` (statut *Stable* chez FASHN) | 0,075 $ / génération ; échecs non facturés | FASHN : pas d'entraînement sur les contenus clients ; images envoyées en base64 supprimées après traitement. On utilise `sync_mode` (résultat non conservé dans l'historique fal). Politique de conservation propre à fal **non encore lue**. |
| Google | `gemini-nano-banana-2.1` (*Stable*) — confirme le « Nano Banana 2.1 » du brief | 0,0336 $ / image 1K ; Batch 0,0168 $ | Niveau **payant** : données non utilisées pour améliorer les produits. Niveau gratuit : utilisées → **ne jamais utiliser le niveau gratuit**. |
| OpenAI | `gpt-image-2.6-flare`, qualité basse et moyenne | facturé en jetons (sortie image 30 $/M) ; coût réel lu dans la réponse | Données API non utilisées pour l'entraînement ; journaux anti-abus jusqu'à 30 jours ; « Zero Data Retention » sur demande approuvée. |

Écarts et points notables :
- Google a changé d'API (`/v1beta/interactions`) et de site de documentation (`aistudio.google.com/docs`).
  `gemini-2.5-flash-image` (premier Nano Banana) est déprécié. Un **Nano Banana 3** et un **Nano Banana 2 Lite** existent :
  non inclus dans le test pour l'instant (ajoutables facilement).
- OpenAI propose aussi `gpt-image-2.6-sunburst` (plus précis en édition, plus cher) : non inclus pour l'instant.
- FASHN vend directement **Try-On Max** (statut *Preview*, haut de gamme) : non inclus (pas via fal, prix à vérifier).
- L'interface renvoie l'image elle-même plutôt qu'une URL du fournisseur : on la stockera dans nos buckets privés,
  sans dépendre du CDN du fournisseur (où elle resterait plusieurs jours).
- Non vérifiable dans la doc : nombre exact de jetons par image chez OpenAI selon la qualité, et noms des champs
  de consommation chez Google. Le rapport marque ces coûts « estimés » (`*`) quand l'API ne renvoie pas le coût exact.

## Décisions attendues de la propriétaire

Voir le résumé de fin de phase dans la conversation.

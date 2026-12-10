# Banc d'essai des moteurs d'essayage (phase 1)

But : savoir **quel moteur d'IA** produit des essayages utilisables (surtout sur le wax et le sur-mesure),
et **à quel coût réel par image réussie**, avant de construire le reste.

## 1. Préparer les cas de test

Un dossier par cas dans `test-cases/` (ce dossier n'est **jamais** envoyé sur GitHub) :

```
test-cases/
  01-robe-wax-longue/
    person.jpg        photo de la personne, corps entier, debout, de face, bonne lumière
    garment.jpg       photo principale du vêtement (de face, entier, fond simple)
    garment-2.jpg     (facultatif) dos
    garment-3.jpg     (facultatif) côté, détail du tissu…
    case.json         {"category": "robe", "fabric": "wax", "description": "robe longue évasée, wax orange et bleu"}
```

- `category` : `robe`, `ensemble`, `haut`, `bas` ou `autre`.
- `fabric` : texte libre (`wax`, `bazin`, `uni`, `dentelle`…) : le rapport compare les moteurs par tissu.
- Les photos des personnes doivent venir de personnes **consentantes** (accord écrit pour ce test).
- Avant l'envoi, chaque photo est réduite (1536 px max) et ses **métadonnées sont supprimées** (position GPS, appareil).

Jeu cible : **20 cas** variés (wax, couleurs vives, robes, ensembles, morphologies, photos de qualités différentes),
dont plusieurs avec 2 à 5 angles du vêtement pour tester « 1 photo » contre « plusieurs angles ».

Pour essayer sans vraies photos : `npm run engine-test:samples` crée 3 cas synthétiques (dessins).

## 2. Estimer le coût (gratuit)

```bash
npm run engine-test
```

Affiche le nombre d'images prévues et le coût estimé. **Aucun appel payant.**

## 3. Lancer réellement (payant)

Mettre les clés dans `.env.local` (`FAL_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`) puis :

```bash
npm run engine-test -- --confirm --max-usd 10
```

- `--max-usd` : plafond strict. Tout appel qui risquerait de le dépasser n'est pas lancé.
- `--engines fashn,nano` : ne tester que certains moteurs.
- En cas d'erreur réseau **non facturée**, une seule nouvelle tentative. Une erreur facturée n'est jamais relancée.
- Une clé invalide arrête tout immédiatement.

Moteurs disponibles :

| id | Moteur | Photos du vêtement | Coût estimé / image |
|---|---|---|---|
| `fashn` | FASHN v1.6 via fal | 1 | 0,075 $ (échecs non facturés) |
| `nano` | Nano Banana 2.1 (Google) | 1 | ≈ 0,038 $ |
| `nano-multi` | Nano Banana 2.1 (Google) | jusqu'à 6 | ≈ 0,04 – 0,05 $ |
| `gpt-low` | GPT Image 2.6 Flare, qualité basse | 1 | ≈ 0,03 $ (estimation prudente) |
| `gpt-medium` | GPT Image 2.6 Flare, qualité moyenne | 1 | ≈ 0,08 $ (estimation prudente) |
| `gpt-low-multi` | GPT Image 2.6 Flare, qualité basse | jusqu'à 6 | ≈ 0,03 $ |
| `simulation` | Faux moteur gratuit (tests) | 1 | 0 $ |

Le coût réel de chaque image est relevé dans le rapport (exact quand l'API le renvoie, sinon estimé et marqué `*`).

## 4. Noter et décider

Ouvrir `engine-reports/<date>/rapport-autonome.html` (fichier unique, lisible sur téléphone).

- Par défaut la notation est **à l'aveugle** (« Moteur A, B, C… ») pour ne pas être influencée.
- Noter chaque image : motif, couleur, coupe, ressemblance (1 à 5) et surtout **Utilisable : Oui / Non**.
- Le résumé calcule en direct : % d'images utilisables (les échecs comptent comme non utilisables),
  coût par image utilisable, et la **recommandation** = le moteur le moins cher qui dépasse 80 % d'images utilisables.
- « Exporter mes notes » produit `notes-essayage.json` à renvoyer pour la recommandation écrite.

Démo gratuite du rapport avec tous les moteurs simulés : `npm run engine-test -- --simulate-all`.

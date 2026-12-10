# Brief de construction — SaaS d'essayage virtuel pour créateurs de mode

> Ce fichier est le point de départ pour Claude Code. Lis-le en entier avant d'écrire du code.
> Il décrit le produit, les décisions déjà prises, l'architecture recommandée, et un plan de construction phase par phase, du début jusqu'à la mise en ligne d'un pilote.
> Les choix techniques marqués **[Recommandé]** peuvent être changés si tu proposes mieux et que tu l'expliques. Les décisions marquées **[Décidé]** viennent de la propriétaire du projet et ne changent pas sans son accord.

---

## 0. Façon de travailler (instructions pour Claude Code)

1. La propriétaire du projet (Nisrin) travaille depuis un téléphone et n'est pas développeuse. Explique tes choix en français, simplement, et résume chaque phase en quelques lignes.
2. Travaille phase par phase. À la fin de chaque phase : lance les tests, fais un commit clair, puis résume ce qui marche, ce qui reste, et les décisions que tu attends d'elle.
3. Ne dépense pas d'argent sans l'avoir dit : tout appel à une API payante en dehors des tests prévus doit être signalé. Ajoute un **plafond de dépense journalier** configurable (voir 6.7).
4. Ne mets jamais de clé secrète dans le dépôt. Utilise des variables d'environnement et un fichier `.env.example` sans valeurs.
5. Les prix, versions et identifiants de modèles d'IA ci-dessous datent du **27/11/2026** et changent vite. **Vérifie la documentation officielle actuelle** (identifiants de modèles, paramètres, prix, conditions d'usage commercial, politique de conservation des données) avant d'implémenter chaque fournisseur.
6. Si une information manque, pose la question à la fin de la phase plutôt que d'inventer. La liste des questions ouvertes est en section 12.
7. Interface en **français**, pensée **mobile d'abord**, légère, utilisable sur une connexion lente (Bénin / Afrique de l'Ouest). Prix affichés en **FCFA**.

---

## 1. Le produit en une phrase

Un SaaS par abonnement où un créateur de mode numérise ses modèles, puis envoie à ses clientes un **lien d'essayage virtuel** : la cliente se voit avec le modèle choisi, valide, et la **demande de commande** arrive dans l'espace du créateur avec le numéro WhatsApp de la cliente.

Valeur : transformer une hésitation en demande qualifiée. Niche : tenues sur mesure et tissus wax, mal servis par les outils internationaux.

## 2. Utilisateurs

- **Créateur / créatrice** (styliste, couturier, boutique) : paie l'abonnement, numérise ses modèles, partage les liens, reçoit les demandes.
- **Cliente** : n'a **ni compte ni paiement**. Ouvre un lien, choisit, envoie une photo, valide, laisse son nom et son numéro WhatsApp.
- **Administratrice** (la propriétaire) : valide les paiements manuels au début, voit l'usage et les coûts.

## 3. Décisions déjà prises [Décidé]

- Pas de site vitrine : seulement l'outil d'essayage par lien.
- **Quota d'essayages dans l'abonnement mensuel du créateur**, pas pour la cliente. La cliente voit seulement un message du type « Vous avez 2 essayages ».
- Limite par cliente : **2 essais** par défaut (3 sur les forfaits supérieurs). Un essai raté pour raison technique **ne compte pas**.
- La cliente parcourt d'abord les modèles via des **images pré-choix**, sélectionne ses favoris (2 maximum), et seulement ensuite utilise ses essayages.
- **Images pré-choix** générées **une seule fois** à l'enregistrement du modèle, en **3 variantes** (morphologie / teint représentatifs de la clientèle), avec **Nano Banana (Gemini)**, puis conservées. Une seule reprise gratuite par modèle si le créateur refuse le résultat.
- Le bouton **« Passer la commande »** n'apparaît qu'après la validation de l'essayage par la cliente. Il enregistre la demande dans l'espace du créateur (modèle, image validée, nom, numéro). Le créateur écrit ensuite à la cliente. **Aucun paiement en ligne de la commande** dans le MVP.
- Mention « **aperçu indicatif** » sur chaque image générée.
- **Le forfait de départ ne dépasse pas 10 000 FCFA par mois.**
- Lien d'essayage **général** (tous les modèles) ou **direct** (un seul modèle).

## 4. Forfaits (valeurs de départ, configurables en base, pas codées en dur) [Décidé sauf ajustements]

| Forfait | Prix/mois | Modèles max | Essayages/mois | Essais par cliente |
|---|---|---|---|---|
| Starter | 9 900 FCFA | 8 | 60 | 2 |
| Pro | 15 000 FCFA | 15 | 120 | 3 |
| Business | 20 000 FCFA | 30 | 220 | 3 |

Règles de quota :
- Le quota est compté en **images générées d'essayage par mois**, partagé entre tous les liens du créateur.
- Alerte au créateur à **80 %** d'utilisation. Possibilité de **packs de recharge** (hors MVP, mais prévoir le modèle de données).
- Quand le quota est épuisé : la page cliente affiche un message poli (« Les essayages de ce créateur sont momentanément indisponibles, contactez-le directement ») et propose le bouton WhatsApp du créateur.
- Les générations d'images pré-choix et de numérisation sont **comptées à part** (coût interne), limitées par le nombre de modèles du forfait, pas par le quota d'essayages.

---

## 5. Parcours détaillés

### 5.1 Parcours créateur : numériser un modèle (« numérisation guidée »)

1. Il ajoute un modèle : nom, prix (FCFA), description courte, catégorie (robe, ensemble, haut, bas, etc.).
2. L'application le guide pour photographier le vêtement. Deux modes :
   - **Rapide** : 2 photos (à plat ou sur cintre).
   - **Précis** : sur mannequin, environ 5 angles (face, dos, côtés, détail du tissu), avec écran guide indiquant l'angle attendu.
3. Contrôle automatique des photos (netteté, éclairage, cadrage, vêtement entièrement visible) avec retour clair si une photo est refusée.
4. Reconstitution : à partir des photos validées, produire une **image propre du vêtement** servant d'entrée au moteur d'essayage (détourage, fond neutre). Voir 6.3.
5. Le créateur voit le résultat et **valide ou reprend** des photos.
6. Une fois validé : génération **unique** des 3 images pré-choix, puis enregistrement du modèle comme « publié ».
7. Objectif : **moins de 10 minutes par modèle**.

À tester (ne pas supposer) : les photos sous plusieurs angles améliorent-elles la fidélité, ou une seule bonne image du vêtement suffit-elle ? La phase 1 doit répondre à cette question.

### 5.2 Parcours cliente : lien et essayage

1. Elle ouvre le lien `/e/{slug}` (général) ou `/e/{slug}/{modele}` (direct). Aucune inscription.
2. Elle voit les modèles avec leurs images pré-choix (3 variantes) et sélectionne ses favoris (2 maximum).
3. Elle envoie **sa photo** (corps entier). Case de **consentement obligatoire** avant l'envoi. Contrôles : taille, format, netteté, corps entier ; si la photo est mauvaise, message clair **sans consommer d'essai**.
4. L'essayage est généré (affichage de progression) et présenté avec « aperçu indicatif ».
5. Elle peut valider ce modèle, ou essayer un autre favori tant qu'il lui reste des essais.
6. Si elle valide : bouton **« Passer la commande »** → formulaire court (prénom, numéro WhatsApp, message optionnel : taille, couleur, délai souhaité).
7. Confirmation à l'écran. Le créateur reçoit la demande dans son espace (et une notification).

### 5.3 Parcours administratrice

- Activer/prolonger un abonnement après vérification d'un paiement Mobile Money manuel (le créateur envoie sa référence de transaction).
- Voir la consommation d'images et le coût estimé par créateur.

---

## 6. Architecture recommandée [Recommandé]

### 6.1 Pile technique
- **Next.js (App Router) + TypeScript + Tailwind CSS**, PWA légère (installable, pages rapides, images compressées).
- **Supabase** : PostgreSQL, Auth, Storage (buckets privés), Row Level Security, tâches planifiées (pg_cron ou équivalent).
- **Hébergement** : Vercel (ou équivalent simple) pour l'application.
- **Fournisseurs d'IA** derrière une interface unique (voir 6.4), pour pouvoir changer de moteur sans réécrire l'application.
- Validation des entrées avec Zod. Tests avec Vitest (unitaires) et Playwright (parcours clés).
- Envoi d'emails transactionnels avec un service simple (Resend ou équivalent) pour les notifications aux créateurs.

### 6.2 Authentification
- Créateurs : email + lien magique (ou mot de passe), et numéro WhatsApp obligatoire dans le profil.
- Administratrice : rôle `admin` sur le compte de la propriétaire.
- Clientes : pas de compte ; une **session anonyme** (cookie signé) sert à compter leurs essais.

### 6.3 Pipeline de numérisation
- Étape A : contrôle qualité des photos (règles locales simples + un appel d'IA vision économique pour juger netteté, cadrage, vêtement entier).
- Étape B : choix de la meilleure image de face, détourage / fond neutre (service de suppression de fond ou modèle d'IA d'édition d'image).
- Étape C : produire `garment_reference.png` (image propre) + métadonnées (catégorie haut/bas/robe, couleurs dominantes).
- Garder cette étape derrière une interface `GarmentDigitizer` : la première version peut être simple ; un traitement plus avancé multi-angles peut venir après le test de la phase 1.

### 6.4 Moteurs d'IA (interface unique `ImageProvider`)
- **Images pré-choix** : Nano Banana 2.1 (Gemini API). Environ 0,0336 $ par image 1K au 27/11/2026. Utiliser le mode batch de Google si disponible (environ moitié prix) car non urgent. **Valider** : identifiant de modèle, disponibilité (des modèles Nano Banana ont été retirés), paramètres d'entrée multi-images.
- **Essayages clientes** : candidat **FASHN v1.6 via fal** (environ 0,075 $ par image au 27/11/2026, échecs non facturés). Alternative à comparer : Nano Banana 2.1 en édition multi-images, GPT Image (qualité basse) et d'autres. **Choix final décidé par le test de la phase 1**.
- Interdit : IDM-VTON de Replicate (licence non commerciale).
- Chaque fournisseur implémente la même interface : `generateTryOn({ personImage, garmentImage, category, options }) -> { imageUrl, costUsd, providerRequestId }` et `generatePreview({ garmentImage, modelProfile }) -> ...`.
- Journaliser **chaque appel** : fournisseur, modèle, coût estimé, durée, succès/échec, créateur concerné. Ceci alimente le suivi des coûts (6.7).
- Prévoir : timeouts, nouvelles tentatives limitées (sans double facturation), file d'attente, état `queued | running | succeeded | failed`.

### 6.5 Modèles de base pour les pré-choix
Il faut **3 profils de mannequins de référence** variés (morphologies et teints représentatifs de la clientèle d'Afrique de l'Ouest). Ils doivent être **générés par IA ou sous licence**, jamais des photos de personnes réelles sans droits. **La propriétaire fournira ou validera ces 3 images** (voir questions ouvertes). Les stocker dans un bucket de ressources de l'application.

### 6.6 Stockage et confidentialité (point sensible : photos de corps)
- Buckets **privés** ; accès uniquement par URL signées à durée courte.
- Photo originale de la cliente : **supprimée dès la génération réussie**, et au plus tard après 24 h en cas d'échec.
- Image d'essayage : conservée **7 jours** si non validée ; **30 jours** si elle est liée à une demande de commande (pour que le créateur puisse traiter la demande). Durées configurables.
- **Jamais** réutiliser les photos des clientes pour entraîner ou améliorer une IA. Vérifier et documenter la politique de conservation et d'entraînement de chaque fournisseur d'IA ; choisir les options « pas de conservation / pas d'entraînement » quand elles existent.
- Case de consentement explicite avant l'envoi de la photo, avec texte clair en français : ce que l'on fait de la photo, combien de temps, qui la voit (le créateur voit uniquement l'image d'essayage validée, pas la photo d'origine, sauf décision contraire).
- Pages **Politique de confidentialité** et **Conditions d'utilisation**. Ce brief n'est pas un avis juridique : prévoir une relecture par un juriste local (droit applicable au Bénin et aux pays ciblés) avant le lancement public.
- Fonction « supprimer mes données » côté cliente via un lien dans la page de résultat.

### 6.7 Coûts, limites et anti-abus
- **Plafond de dépense journalier** configurable par variable d'environnement : si atteint, les générations sont suspendues et l'administratrice est alertée.
- Limites de débit par IP et par session ; **captcha** (Cloudflare Turnstile ou équivalent) avant la première génération.
- Contrôle d'un essai par couple (session, modèle) pour éviter les répétitions gratuites ; compter les essais par session **et** par empreinte de numéro/IP quand le numéro est connu.
- Vérification atomique du quota en base (fonction SQL transactionnelle) pour éviter les dépassements en cas de requêtes simultanées.
- Rejeter les images illicites ou non conformes (nudité, mineurs, etc.) via le filtre du fournisseur et un contrôle de sécurité ; documenter le comportement.

### 6.8 Paiement des abonnements
- **MVP : manuel** (Mobile Money). Le créateur choisit un forfait, voit les instructions de paiement, saisit sa référence de transaction ; l'administratrice active l'abonnement.
- **Après le pilote** : intégration d'une passerelle de paiement locale (par exemple FedaPay, Kkiapay, CinetPay ou équivalent) avec webhooks, renouvellement et relance. À vérifier dans la documentation officielle au moment de l'intégration.

---

## 7. Modèle de données (point de départ, à affiner)

- `profiles` : id (= auth user), role (`creator|admin`), nom, nom de marque, whatsapp, pays, créé le.
- `plans` : code, nom, prix_fcfa, max_modeles, quota_essayages_mensuel, essais_par_cliente, actif.
- `subscriptions` : creator_id, plan_code, statut (`pending|active|expired`), début, fin, référence_paiement, validé_par.
- `garments` (modèles) : creator_id, nom, prix_fcfa, description, catégorie, statut (`draft|digitizing|ready|published|archived`), reference_image_path.
- `garment_photos` : garment_id, angle, path, contrôle_qualité (json), statut.
- `garment_previews` : garment_id, variante (1-3), path, régénérations_utilisées.
- `share_links` : creator_id, slug, garment_id (nullable = lien général), actif.
- `tryon_sessions` : share_link_id, cookie_id, hash_ip, essais_utilisés, créé le.
- `tryons` : session_id, garment_id, statut, provider, coût_estimé_usd, image_path, validé (bool), compte_dans_quota (bool), erreur.
- `order_requests` (demandes) : creator_id, garment_id, tryon_id, prénom, whatsapp, message, statut (`new|contacted|confirmed|closed`), créé le.
- `usage_ledger` : creator_id, période (mois), type (`tryon|preview|digitize`), quantité, coût_estimé_usd.
- `consents` : session_id, version_du_texte, horodatage.
- `provider_calls` : journal technique de chaque appel d'IA (voir 6.4).

Activer **Row Level Security** partout : un créateur ne voit que ses données ; la cliente passe uniquement par des routes serveur contrôlées.

---

## 8. Plan de construction, phase par phase

Pour chaque phase : objectif, livrables, critères d'acceptation. Ne passe à la suivante que si les critères sont remplis, sauf accord explicite de la propriétaire.

### Phase 0 — Mise en place
- Dépôt Git, structure du projet, lint/format, `.env.example`, README en français (comment lancer en local).
- Projet Supabase, schéma initial (migrations versionnées), seed des forfaits.
- **Critère** : l'application démarre en local, se connecte à la base, une page d'accueil de test s'affiche.

### Phase 1 — Test de qualité des moteurs (décisif, avant tout le reste)
- Un script en ligne de commande qui prend un dossier de cas de test (photo de personne + image de vêtement) et génère l'essayage avec chaque moteur candidat, puis produit un **rapport HTML** comparatif (images côte à côte, coût, durée).
- Jeu de test cible : **20 cas** (wax, couleurs vives, robes, ensembles, morphologies variées, photos de qualités différentes). La propriétaire fournit les photos ; en attendant, utilise des images d'exemple libres de droits.
- Variantes à comparer : FASHN v1.6 ; Nano Banana 2.1 (édition multi-images) ; GPT Image (qualité basse/moyenne) ; une photo du vêtement vs plusieurs angles.
- Grille de notation dans le rapport (à remplir par la propriétaire) : fidélité du vêtement (motif, couleur, coupe), ressemblance de la personne, image utilisable (oui/non).
- **Critère de décision** : garder le moteur le moins cher qui dépasse environ **80 %** d'images utilisables. Si aucun ne tient sur le sur-mesure, signaler et proposer de limiter l'option aux modèles simples avant de continuer.
- **Livrable** : rapport + recommandation écrite (moteur, coût réel par image réussie).

### Phase 2 — Authentification et espace créateur
- Inscription / connexion créateur, profil (marque, WhatsApp).
- Tableau de bord vide avec navigation mobile, état de l'abonnement, quota restant.
- **Critère** : un créateur se connecte, voit son espace, ne voit pas les données d'un autre (tests RLS).

### Phase 3 — Numérisation guidée d'un modèle
- Assistant pas à pas (modes rapide et précis), téléversement des photos avec compression côté client, contrôle qualité, reconstitution de l'image propre, validation par le créateur.
- Limite du nombre de modèles selon le forfait.
- **Critère** : un créateur numérise un modèle en moins de 10 minutes sur téléphone ; les mauvaises photos sont refusées avec un message clair.

### Phase 4 — Images pré-choix
- Génération unique des 3 variantes avec Nano Banana, mise en file d'attente, états visibles, une reprise gratuite par modèle.
- Validation et publication du modèle.
- **Critère** : chaque modèle publié a 3 images pré-choix conservées ; aucune régénération automatique ; coûts journalisés.

### Phase 5 — Lien d'essayage et parcours cliente
- Liens général et direct (`/e/...`), pages cliente rapides, sélection de 2 favoris, consentement, contrôle de la photo, génération avec le moteur retenu en phase 1, mention « aperçu indicatif », limite d'essais par cliente, gestion des essais ratés (non comptés).
- Quota atomique côté serveur, messages en cas de quota épuisé.
- **Critère** : parcours complet testé sur téléphone ; impossible de dépasser les essais autorisés ni le quota, même avec des requêtes simultanées.

### Phase 6 — Demandes de commande
- Validation de l'essayage → bouton « Passer la commande » → formulaire (prénom, WhatsApp, message) → enregistrement.
- Liste des demandes dans l'espace créateur (statuts nouveau / contacté / confirmé / clos), bouton « Écrire sur WhatsApp » (lien `wa.me` pré-rempli avec le modèle), notification par email.
- **Critère** : une demande créée côté cliente apparaît côté créateur avec modèle, image validée et numéro ; le créateur l'ouvre sur WhatsApp en un clic.

### Phase 7 — Forfaits, quotas et administration
- Page de choix de forfait, instructions de paiement manuel, saisie de la référence de transaction.
- Espace administratrice : activer un abonnement, voir la consommation et le coût par créateur, journal des appels d'IA.
- Alerte à 80 % du quota, blocage propre à 100 %.
- **Critère** : cycle complet « choisir un forfait → payer manuellement → activation → consommation → alerte ».

### Phase 8 — Confidentialité, sécurité, robustesse
- Suppressions automatiques planifiées (photos originales, essayages expirés), fonction « supprimer mes données », pages légales, captcha, limites de débit, plafond de dépense journalier, journal des erreurs.
- Revue de sécurité : RLS, URLs signées, validation des entrées, taille et type des fichiers, secrets.
- **Critère** : aucune photo de cliente ne reste au-delà des durées prévues (test automatisé avec des horloges simulées) ; pas de clé en clair dans le dépôt.

### Phase 9 — Qualité et pilote
- Tests Playwright sur les deux parcours principaux, test sur connexion lente simulée, correction des lenteurs (poids des images, chargement progressif).
- Mise en production, domaine, sauvegardes, suivi des erreurs.
- **Pilote** : 5 créateurs offerts pendant 2 semaines. Mesures à afficher dans l'administration : essayages effectués, taux de validation, demandes reçues, coût moyen par image réussie, abandons par étape.
- **Critère de succès du pilote** : au moins un tiers des créateurs reçoit des demandes de commande réelles via le lien ; le coût réel par demande est compatible avec les forfaits.

---

## 9. Hors périmètre du MVP (ne pas construire maintenant)

Croquis dessinés transformés en rendu réaliste ; statistiques détaillées ; thèmes personnalisés ; comptes pour les clientes ; paiement en ligne de la commande ; application mobile native ; passerelle de paiement des abonnements (après le pilote) ; multi-langues autres que le français ; marketplace regroupant plusieurs créateurs.

## 10. Indicateurs à suivre dès le début

- Coût moyen par image **réussie** (pas seulement par image générée).
- Taux d'images utilisables selon le type de tissu (wax, uni, etc.).
- Parcours cliente : lien ouvert → favoris choisis → photo envoyée → essayage généré → validé → demande envoyée.
- Quota consommé par créateur et marge par forfait (prix − coûts d'IA − frais).

## 11. Risques à garder en tête

- Rendu infidèle sur wax et sur-mesure : le test de la phase 1 décide si le produit est viable tel quel.
- Dépendance aux API d'IA (prix, modèles retirés, conditions d'usage) : toujours passer par l'interface `ImageProvider`.
- Photos de corps = données sensibles : consentement, suppression, aucune réutilisation, relecture juridique.
- Friction à la numérisation : beaucoup de créateurs n'ont ni mannequin ni habitude de photographier ; soigner le guide.
- Abus (essayages gratuits en boucle, contenus inappropriés) : limites, captcha, plafond de dépense.
- Coûts : une image ratée coûte quand même ; surveiller le coût réel par image réussie.

## 12. Questions ouvertes à poser à la propriétaire (au fil des phases)

1. Nom du produit et domaine ? (nécessaire avant la phase 9)
2. Les 3 mannequins de référence pour les pré-choix : les fournit-elle, ou génère-t-on des propositions à valider ? (phase 4)
3. Jeu de 20 photos de test avec de vrais modèles wax et photos de personnes consentantes ? (phase 1)
4. Durées de conservation exactes des images (7 jours / 30 jours) et visibilité de la photo d'origine pour le créateur ? (phase 8)
5. Numéro Mobile Money et instructions de paiement à afficher pour les abonnements manuels ? (phase 7)
6. Pays cibles pour le lancement (Bénin d'abord ?) et exigences légales locales à respecter ? (phase 8)
7. Faut-il demander le numéro WhatsApp de la cliente seulement à la commande (choix actuel) ou avant l'essayage ? (phase 5)

---

## 13. Premier message à envoyer à Claude Code

« Lis `BRIEF_CLAUDE_CODE.md`. Commence par la phase 0 puis la phase 1 (test de qualité des moteurs d'essayage). Explique-moi chaque étape en français simple, vérifie la documentation officielle actuelle de chaque API avant de les utiliser, ne dépense rien sans me le dire, et pose-moi les questions ouvertes au fur et à mesure. »

# CLAUDE.md — Laurent Tutorat

Portail web pour un service de tutorat privé 1:1 en maths et sciences (Secondaire 1 à 5 et Cégep) à Québec.
Parents : créent un compte, ajoutent le profil de leurs enfants, réservent des séances de 1 h à 3 h (une ou plusieurs à la fois), voient l'historique et les comptes-rendus.
Admin (le tuteur, Laurent) : gère ses disponibilités, les fiches élèves, les comptes-rendus et le suivi des virements Interac.

## Règle de travail
Pour toute nouvelle fonctionnalité : propose d'abord l'approche technique en 2-3 phrases, attends mon accord, puis code.
Pour une correction de bug ou une demande précise et petite : fais-la directement.

## Stack (imposée)
- Next.js 16 (App Router), TypeScript `strict: true`. **Lis `AGENTS.md` et la doc dans `node_modules/next/dist/docs/` avant d'utiliser une API Next.js** : cette version diffère de tes connaissances (ex. `src/proxy.ts` remplace `middleware.ts`, `searchParams`/`params` sont des Promise, types globaux `PageProps<"/route">` et `LayoutProps<"/route">`).
- Tailwind CSS 4 + shadcn/ui (composants dans `src/components/ui/`, style new-york) + Lucide.
  Le registre shadcn peut être inaccessible : si `npx shadcn add` échoue, copie le composant depuis `github.com/shadcn-ui/ui/apps/v4/registry/new-york-v4/ui/` et remplace l'import `cn` par `@/lib/utils`.
- Supabase : Postgres, Auth, RLS. Clients dans `src/lib/supabase/` (`server.ts`, `client.ts`, `admin.ts` = service role, serveur uniquement, contourne le RLS).
- Courriels : envoyés via Gmail SMTP (pas de domaine pour l'instant, donc pas de Resend). Auth Supabase configuré avec SMTP Gmail. Courriels transactionnels de l'app : nodemailer + gabarits React Email. Garder l'envoi derrière une seule fonction `sendEmail()` dans `src/lib/email.ts` pour pouvoir passer à Resend plus tard.
- Déploiement : Vercel.
- `cacheComponents` est volontairement désactivé (`next.config.ts`) : presque toutes les pages lisent la session.

## Commandes
```bash
npm run dev          # http://localhost:3000
npx next typegen     # à lancer avant tsc si .next/ n'existe pas (génère PageProps/LayoutProps)
npx tsc --noEmit
npm run lint
npm run build
```
**Avant de dire qu'une tâche est terminée** : `npx tsc --noEmit`, `npm run lint` et `npm run build` doivent passer sans erreur.

## Langue
- Interface : français québécois naturel, professionnel, rassurant pour des parents. Vouvoiement des parents.
- Code, noms de variables, tables SQL, commentaires : anglais.
- URL visibles : en français (`/portail/eleves`, `/admin/disponibilites`).

## Base de données
- Migrations dans `supabase/migrations/`, nommées `YYYYMMDDHHMMSS_description.sql`. **Ne jamais modifier une migration déjà appliquée** : en créer une nouvelle.
- Je les exécute moi-même dans le SQL Editor de Supabase. Indique-moi clairement quelle migration exécuter et quel résultat attendre.
- Après un changement de schéma, mets à jour `src/types/database.types.ts` (format `supabase gen types`) ou dis-moi de lancer :
  `npx supabase gen types typescript --project-id eidvjanwtqoonmmgolee --schema public > src/types/database.types.ts`
- Fonctions SQL : `security definer` + `set search_path = ''` + noms qualifiés `public.`. Révoquer `execute` à `public, anon`, accorder à `authenticated`.

### Schéma (résumé)
- `profiles` (1:1 `auth.users`, `role` = `parent` | `admin` | `student`, `referral_source`, `privacy_consent_at`, `deletion_requested_at` — Loi 25, modifiables seulement via RPC `accept_privacy_policy` / `request_account_deletion`). Créé par trigger à l'inscription, rôle toujours `parent`. Seules les colonnes `full_name`, `phone`, `address`, `postal_code` (normalisé `G1L 2A3`) sont modifiables via l'API (privilèges par colonne).
- `students` (`parent_id`, `email` facultatif = reçoit en copie les courriels de ses séances, `grade_level` sec1..sec5/cegep, `math_track` cst/ts/sn, `subjects subject[]`, `difficulties`, `goals`, `archived_at`). Contraintes CHECK : matières cohérentes avec le niveau ; séquence obligatoire en Sec 4-5 si `math` est choisi, interdite ailleurs.
- **Comptes élèves** : `students.user_id` (→ `auth.users`, jamais modifiable via l'API : privilèges par colonne) relie une fiche élève au compte de l'élève (`role = 'student'`). Le parent invite via `students.email` : RPC `create_student_invite` (jeton aléatoire envoyé par courriel, seul son SHA-256 est stocké dans `student_invites`, 14 jours), page publique `/invitation/[token]` (`get_student_invite`, inscription avec le courriel de l'invitation), puis `claim_student_invite` (compte neuf et vide, même courriel). `revoke_student_access` remet le compte en `parent` vide. Politiques RLS « student … own » via `my_student_id()` / `my_student_parent_id()` : l'élève voit seulement sa fiche, ses séances, comptes-rendus publiés, documents (dossier `<parent_id>/<student_id>/`) et examens ; une politique restrictive l'empêche de créer des enfants. `book_sessions` / `reschedule_session` / `cancel_session` acceptent l'élève lié (séance au nom du parent, adresse et limite quotidienne de la famille ; frais d'annulation tardive acceptables par le parent seulement : `LATE_CANCELLATION_PARENT_ONLY`). `my_family()` donne le contact et l'adresse du parent de la famille.
- `availability_rules` (jour ISO 1=lundi, `start_time`/`end_time` en heure locale, `allowed_modes`), `availability_blocks` (plages bloquées en `timestamptz`). Admin seulement.
- `sessions` (`starts_at`/`ends_at` timestamptz, durée de 1 h à 3 h par tranches de 30 min, `mode` online/in_person, `status` booked/completed/cancelled/no_show, `payment_status` pending/paid, `price_cents` = **total** : prorata du tarif horaire + `travel_fee_cents` ; `location` = adresse de la famille pour une séance en personne). Contrainte d'exclusion anti-chevauchement. FK composite `(student_id, parent_id)`.
- `session_reports` (visible au parent seulement si `published_at` non nul).
- `documents` (fichiers déposés par le parent, bucket Storage privé `documents`, chemin `<parent_id>/<student_id>/<fichier>`, RLS table + Storage ; ouverture via `/fichiers/[id]` = URL signée 60 s ; 20 Mo par fichier, jusqu'à 100 fichiers et 200 Mo par envoi (`recordDocuments`, une seule notification), exécutables refusés : `src/lib/documents.ts`).
- `sessions.reminder_sent_at` : rempli par le cron des rappels (`/api/cron/rappels`, `vercel.json`, protégé par `CRON_SECRET`, client admin car non déclenché par un utilisateur).
- `google_integration` (singleton, jeton OAuth Google du tuteur). RLS sans politique + tous les privilèges révoqués : **seul le service role** y accède, uniquement depuis `src/lib/google/` (lecture du jeton pour synchroniser l'agenda) et les routes admin `/api/google/connect|callback`. L'admin voit l'état via la RPC `google_integration_status()`. Événements Google à id déterministe `lt<uuid sans tirets>` (`syncSessionToGoogle`, appelé en `after()` après réservation, annulation, déplacement, changement de lien). Les plages occupées de l'agenda Google raccourcissent les débuts possibles dans `getAvailableStarts` et revérifiées avant `book_sessions` / `reschedule_session`. Tout échoue en douceur si Google est indisponible.
- `exams` (examens/tests/travaux notés par le parent : `kind`, `subject` facultatif, `title`, `exam_date` date locale, `start_time` facultatif, `notes`). FK composite `(student_id, parent_id)`. RLS : parent = ses enfants, admin = tout. Suppression définitive permise.
- `app_settings` (une ligne : `interac_email`, `session_price_cents` = 4500 = tarif **horaire**, `travel_buffer_minutes` = 15, `travel_fee_cents` = 1000, `in_person_postal_prefixes` = {G1J,G1L} (secteurs desservis en personne), `daily_limit_minutes` = 120, `late_cancellation_fee_percent` = 50, `online_meeting_url`, délais). Modifiable dans `/admin/parametres`.
- RPC : `get_available_starts(p_from, p_to, p_ignore_session)` (débuts possibles au quart d'heure + durée max par mode ; la page n'affiche que des débuts espacés de 30 min dans chaque plage libre, donc l'horaire repart après chaque séance), `book_sessions(p_student_id, p_sessions jsonb, p_parent_message)` (plusieurs séances, tout ou rien), `cancel_session(p_session_id, p_reason, p_accept_late_fee)`, `reschedule_session` (conserve la durée et le mode). Délai de déplacement : une séance en personne doit être séparée de toute autre séance par `travel_buffer_minutes` ; deux séances en ligne peuvent se suivre. Fonctions internes non exposées : `free_ranges` (multirange du temps libre d'un jour pour un mode), `session_range_bookable`, `parent_day_minutes`. Elles lèvent des codes stables (`SLOT_UNAVAILABLE`, `CANCELLATION_WINDOW_PASSED`, …) traduits dans `src/lib/errors.ts` → `rpcErrorMessage()`.

## Sécurité (non négociable)
- Toute requête utilisateur passe par le client Supabase serveur (`@/lib/supabase/server`) avec la session : le RLS fait foi. Ne jamais utiliser `createAdminClient()` pour une action déclenchée par un utilisateur.
- **Les parents n'écrivent jamais directement dans `sessions`** : uniquement via les RPC.
- Un parent ne voit jamais les données ni les créneaux réservés d'un autre parent. Les créneaux libres passent uniquement par `get_available_starts`.
- Chaque Server Action revérifie l'utilisateur (`requirePortalUser()` = parent ou élève, `requireParent()` = parent seulement, `requireAdmin()` dans `src/lib/auth/guards.ts` ; `user.familyParentId` = parent propriétaire des lignes) et valide les entrées avec zod (`src/validations/`).
- Redirections : uniquement des chemins relatifs via `safeNextPath()` / `postAuthDestination()` (`src/lib/auth/paths.ts`).
- Aucun secret dans le code ni dans le dépôt. `.env.local` n'est jamais commité.

## Dates et fuseau horaire
- Stockage : `timestamptz`. Affichage : toujours via `src/lib/datetime.ts` (`APP_TIME_ZONE = "America/Toronto"`, locale `fr-CA`). Jamais `toLocaleString()` sans `timeZone`.
- Disponibilités récurrentes : heure locale, interprétées en `America/Toronto` côté SQL.
- Montants : en cents dans la base, affichés via `formatCents()` (`src/lib/money.ts`).

## Interface (mobile d'abord)
La majorité des parents arrivent depuis Facebook sur téléphone, souvent dans le navigateur intégré de Facebook.
- Zéro défilement horizontal. Une colonne sur mobile, `max-w-3xl` sur grand écran.
- Boutons et champs : hauteur `h-12`, texte `text-base` (16 px minimum, sinon iOS zoome).
- Réutiliser `TextField`, `SubmitButton`, `FormAlert` (`src/components/forms/`) et le pattern `useActionState` + `FormState` (`src/lib/forms.ts`).
- Préférer les contrôles natifs (`<select>`, cases à cocher) aux menus déroulants complexes.
- Authentification : jamais de lien magique comme parcours principal, jamais de Google OAuth (bloqués ou cassés dans le navigateur Facebook). Le parcours est courriel + mot de passe ou code à 6 chiffres.

## Code
- Fichiers complets, prêts pour la production. Pas de `// TODO`, pas de `// ... reste du code`, pas de code mort.
- Server Components par défaut ; `"use client"` seulement si nécessaire.
- Mutations : Server Actions dans `src/actions/<domaine>.ts`. Lectures réutilisables : `src/queries/<domaine>.ts`.
- Libellés métier (niveaux, séquences, matières, statuts) centralisés dans `src/lib/catalog.ts`.

## Règles métier
- Niveaux : Secondaire 1, 2, 3 ; Secondaire 4 et 5 (CST, TS, SN) ; Cégep (Calcul différentiel, Calcul intégral, Algèbre linéaire, Physique mécanique, Électricité et magnétisme, Chimie).
- Séances de 1 h à 3 h, par tranches de 30 min, en ligne ou en personne. Tarif 45 $/h, au prorata (1 h 30 = 67,50 $). Un parent peut réserver jusqu'à 10 séances d'un coup, et au plus `app_settings.daily_limit_minutes` (2 h) par jour, tous enfants confondus (l'admin peut dépasser en déplaçant une séance). Règles partagées client/serveur dans `src/lib/booking.ts`.
- Séances en personne : au domicile de la famille (adresse + code postal enregistrés dans le profil au moment de réserver, `ADDRESS_REQUIRED` sinon). Offertes seulement si le code postal de la famille commence par un des `in_person_postal_prefixes` (3 premiers caractères, Limoilou par défaut) : sinon `IN_PERSON_OUT_OF_AREA`, et la page de réservation n'affiche que « En ligne ». `book_sessions` ajoute `travel_fee_cents` (10 $) à **chaque** séance en personne. Les séances existantes gardent leur mode et leur prix (déplacement permis). Les frais d'annulation tardive se calculent sans les frais de déplacement (`sessionLateFeeCents`).
- Paiement par virement Interac : afficher le courriel Interac (`app_settings.interac_email`) et le montant à la réservation. L'admin marque `paid`.
- Annulation gratuite par le parent jusqu'à 24 h avant le début. À moins de 24 h (et avant le début), le parent peut encore annuler en acceptant des frais de `app_settings.late_cancellation_fee_percent` (50 %) du prix, stockés dans `sessions.cancellation_fee_cents`. Une absence (`no_show`) est due au complet. Le montant dû par séance est la colonne générée `sessions.amount_due_cents` : tous les totaux « à payer » l'utilisent. Le déplacement par le parent reste interdit à moins de 24 h. L'admin annule sans frais.

## Feuille de route
1. ✅ Schéma SQL + RLS
2. ✅ Squelette Next.js + authentification
3. ✅ Profils élèves
4. ✅ Réservation (heures de début dynamiques + délai de déplacement, plusieurs séances, limite/jour, Interac, courriels), annulation avec frais tardifs, calendriers parent (examens) et admin
5. ✅ Admin : fiche séance `/admin/seances/[id]` (payée, terminée, absence, annulation, lien, notes), `/admin/paiements`, `/admin/parametres`, `/admin/disponibilites`
6. ✅ Notes de rencontre (privées ou publiées, courriel au parent)
7. ✅ Documents (`/portail/documents`, fiche élève admin)
8. ✅ Mes séances (`/portail/seances`, déplacement, compte-rendu, lien de rencontre)
9. ✅ Loi 25 (`/confidentialite`, consentement, demande de suppression), profil parent, pages d'erreur
10. ✅ Rappels la veille (Vercel Cron 14 h UTC)
11. ✅ Mise en ligne Vercel (`https://laurent-tutorat.vercel.app`)
12. ✅ Connexion Google Agenda (synchro des séances, blocage par les rendez-vous personnels)
13. Nom de domaine ; passage à Resend quand un domaine existe

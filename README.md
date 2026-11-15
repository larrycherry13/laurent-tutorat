# Laurent Tutorat — portail parents + tableau de bord tuteur

Next.js 16 (App Router, TypeScript strict) · Tailwind 4 + shadcn/ui · Supabase (Postgres, Auth, RLS) · Resend · Vercel.

## 1. Installation locale

```bash
npm install
cp .env.example .env.local   # puis remplir les 4 valeurs
npm run dev                  # http://localhost:3000
```

| Variable | Où la trouver |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Integrations > Data API > API URL, **sans** `/rest/v1/` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Project Settings > API Keys > Publishable key |
| `SUPABASE_SECRET_KEY` | Project Settings > API Keys > Secret key (serveur uniquement) |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` en local, l'URL Vercel en production |

## 2. Base de données

Exécuter, dans l'ordre, dans le SQL Editor (une seule fois chacune) :

1. `supabase/migrations/20261115000000_init.sql` (déjà fait)
2. `supabase/migrations/20261115010000_referral_source.sql`

Après chaque changement de schéma, régénérer les types :

```bash
npx supabase gen types typescript --project-id <project-ref> --schema public > src/types/database.types.ts
```

## 3. Configuration Supabase Auth

**Authentication > Sign In / Providers > Email**
- Enable Email provider : activé · Confirm email : activé
- Email OTP Length : **6** · Email OTP Expiration : **3600**

**Authentication > URL Configuration**
- Site URL : `http://localhost:3000` (puis l'URL de production)
- Redirect URLs : `http://localhost:3000/**` (puis `https://<domaine>/**`)

**Authentication > Emails > Templates** : coller le contenu de `supabase/templates/` :

| Gabarit Supabase | Fichier | Sujet |
|---|---|---|
| Confirm signup | `confirmation.html` | `Votre code de confirmation : {{ .Token }}` |
| Magic Link | `magic_link.html` | `Votre code de connexion : {{ .Token }}` |
| Reset Password | `recovery.html` | `Réinitialiser votre mot de passe : {{ .Token }}` |

**Envoi des courriels.** Le service intégré de Supabase n'envoie qu'aux membres de l'équipe du projet, avec une limite très basse : suffisant pour tester avec ton propre courriel, inutilisable pour les parents. Avant d'ouvrir aux parents : Authentication > Emails > SMTP Settings avec Resend (`smtp.resend.com`, port `465`, utilisateur `resend`, mot de passe = clé API Resend) et un domaine vérifié dans Resend.

## 4. Parcours d'authentification

Les parents arrivent surtout depuis Facebook, dont le navigateur intégré casse les liens magiques (le lien s'ouvre dans un autre navigateur) et bloque Google OAuth. Le parcours principal est donc :

- **Inscription** : courriel + mot de passe → code à 6 chiffres saisi dans la même page (`/verifier`).
- **Connexion** : mot de passe, ou code à 6 chiffres sans mot de passe.
- **Mot de passe oublié** : code à 6 chiffres → `/nouveau-mot-de-passe`.
- Le lien dans le courriel (`/auth/confirm`) reste un plan B qui fonctionne dans n'importe quel navigateur.

Rôles : tout nouveau compte est `parent`. `/portail` est réservé aux parents, `/admin` à l'admin ; la redirection selon le rôle se fait dans les layouts (`src/lib/auth/guards.ts`). `src/proxy.ts` rafraîchit la session et protège les routes privées.

## 5. Structure

```
src/
├── proxy.ts                  # Rafraîchit la session Supabase, protège /portail /admin
├── actions/auth.ts           # Server Actions : inscription, connexion, codes, mot de passe
├── app/
│   ├── page.tsx              # Accueil public
│   ├── (auth)/               # connexion, inscription, verifier, mot-de-passe-oublie, nouveau-mot-de-passe
│   ├── auth/confirm|callback # Liens des courriels (token_hash, PKCE)
│   ├── portail/              # Parent
│   └── admin/                # Tuteur
├── components/{ui,forms,auth,layout}/
├── lib/                      # supabase/, auth/, env, errors, datetime, money, forms
├── validations/              # Schémas zod (messages en français)
└── types/database.types.ts
supabase/{migrations,templates,seed.sql}
```

## 6. Décisions

- `cacheComponents` désactivé : presque toutes les pages lisent la session ; le rendu dynamique classique garde les gardes d'accès simples.
- Police système (aucun téléchargement de police) : plus rapide sur mobile.
- Champs de saisie à 16 px minimum : évite le zoom automatique d'iOS.

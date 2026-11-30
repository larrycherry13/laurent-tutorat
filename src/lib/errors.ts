import type { AuthError } from "@supabase/supabase-js";

const AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: "Courriel ou mot de passe incorrect.",
  email_not_confirmed: "Votre courriel n'est pas encore confirmé.",
  user_already_exists: "Un compte existe déjà avec ce courriel. Connectez-vous plutôt.",
  email_exists: "Un compte existe déjà avec ce courriel. Connectez-vous plutôt.",
  weak_password: "Ce mot de passe est trop facile à deviner. Choisissez-en un plus robuste.",
  same_password: "Le nouveau mot de passe doit être différent de l'ancien.",
  otp_expired: "Ce code est expiré ou invalide. Demandez-en un nouveau.",
  over_email_send_rate_limit: "Trop de courriels envoyés. Patientez une minute avant de réessayer.",
  over_request_rate_limit: "Trop de tentatives. Patientez quelques minutes avant de réessayer.",
  email_address_invalid: "Cette adresse courriel n'est pas acceptée.",
  otp_disabled: "Aucun compte n'est associé à ce courriel. Créez un compte d'abord.",
  signup_disabled: "Les inscriptions sont temporairement fermées.",
  user_not_found: "Aucun compte n'est associé à ce courriel.",
  session_not_found: "Votre session a expiré. Reconnectez-vous.",
  session_expired: "Votre session a expiré. Reconnectez-vous.",
};

const GENERIC = "Une erreur est survenue. Réessayez dans quelques instants.";

export function authErrorMessage(error: AuthError | null | undefined): string {
  if (!error) return GENERIC;
  if (error.code && AUTH_MESSAGES[error.code]) return AUTH_MESSAGES[error.code];
  if (error.status === 429) return AUTH_MESSAGES.over_request_rate_limit;
  return GENERIC;
}

/** Stable error codes raised by the SQL RPCs (book_sessions, cancel_session, reschedule_session). */
const RPC_MESSAGES: Record<string, string> = {
  NOT_AUTHENTICATED: "Votre session a expiré. Reconnectez-vous.",
  STUDENT_NOT_FOUND: "Cet élève est introuvable.",
  SETTINGS_MISSING: "La réservation n'est pas encore configurée. Contactez Laurent.",
  SLOT_UNAVAILABLE: "Ce créneau vient d'être réservé ou n'est plus disponible. Choisissez-en un autre.",
  IN_PERSON_OUT_OF_AREA:
    "Les séances en personne ne sont pas offertes dans votre secteur. Choisissez plutôt une séance en ligne.",
  MODE_NOT_ALLOWED: "Ce format (en ligne ou en personne) n'est pas offert pour ce créneau.",
  DAILY_LIMIT_EXCEEDED:
    "La limite d'heures de tutorat par jour est atteinte pour cette journée. Choisissez une autre journée ou une séance plus courte.",
  LATE_CANCELLATION_PARENT_ONLY:
    "La séance commence dans moins de 24 h : des frais d'annulation s'appliquent et seul votre parent peut confirmer cette annulation.",
  STUDENT_EMAIL_MISSING: "Ajoutez d'abord le courriel de l'élève dans son profil.",
  STUDENT_ALREADY_LINKED: "Cet élève a déjà son propre accès.",
  INVITE_INVALID: "Cette invitation n'est plus valide. Demandez à votre parent de vous en envoyer une nouvelle.",
  INVITE_EMAIL_MISMATCH:
    "Vous êtes connecté avec un autre courriel que celui de l'invitation. Déconnectez-vous, puis créez votre compte avec le courriel de l'invitation.",
  ACCOUNT_NOT_ELIGIBLE:
    "Ce compte est déjà utilisé comme compte parent. Créez un nouveau compte avec le courriel de l'invitation.",
  ADDRESS_REQUIRED: "Indiquez votre adresse et votre code postal pour une séance en personne.",
  INVALID_DURATION: "Une séance dure de 1 h à 3 h, par tranches de 30 minutes.",
  INVALID_BOOKING: "Cette réservation n'est pas valide. Rechargez la page et choisissez à nouveau vos plages.",
  SESSION_NOT_FOUND: "Cette séance est introuvable.",
  LATE_CANCELLATION_FEE:
    "La séance est maintenant dans les 24 dernières heures : des frais d'annulation tardive s'appliquent. Rechargez la page pour voir le montant avant de confirmer.",
  SESSION_NOT_CANCELLABLE: "Cette séance ne peut plus être annulée.",
  SESSION_NOT_RESCHEDULABLE: "Cette séance ne peut plus être déplacée.",
  CANCELLATION_WINDOW_PASSED:
    "Il reste moins de 24 heures avant la séance : elle ne peut plus être annulée ni déplacée en ligne. Écrivez directement à Laurent.",
};

export function rpcErrorMessage(error: { message?: string } | null | undefined): string {
  const code = error?.message?.trim();
  return (code && RPC_MESSAGES[code]) || GENERIC;
}

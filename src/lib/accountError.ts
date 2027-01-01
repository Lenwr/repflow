export function accountError(error: unknown, fallback: string): string {
  switch ((error as {code?: string})?.code) {
    case "auth/email-already-in-use":
      return "Un compte utilise déjà cette adresse. Choisissez « Se connecter ».";
    case "auth/invalid-email":
    case "auth/missing-email":
      return "Vérifiez votre adresse e-mail.";
    case "auth/weak-password":
      return "Choisissez un mot de passe d’au moins 6 caractères.";
    case "auth/password-does-not-meet-requirements":
      return "Choisissez un mot de passe plus fort avec des lettres, des chiffres et un symbole.";
    case "auth/user-not-found":
    case "auth/invalid-credential":
    case "auth/wrong-password":
      return "Adresse e-mail ou mot de passe incorrect.";
    case "auth/user-disabled":
      return "Ce compte est désactivé. Contactez l’assistance Repflow.";
    case "auth/too-many-requests":
      return "Trop de tentatives. Patientez avant de réessayer.";
    case "auth/network-request-failed":
    case "unavailable":
    case "deadline-exceeded":
      return "Connexion interrompue. Vérifiez votre accès à Internet et réessayez.";
    case "auth/operation-not-allowed":
      return "La connexion par e-mail est indisponible. Contactez l’assistance Repflow.";
    default:
      return fallback;
  }
}

/** Réponse de GET /api/v1/config (publique). */
export interface AppConfig {
  /** URL de l'API Digomis Auth, vue depuis le navigateur. */
  authUrl: string;
  /** Page de connexion Digomis (on y ajoute ?redirect=…). */
  authLoginUrl: string;
  /** URL du portail Digomis (liste des applis, compte). */
  portalUrl: string;
  /** Adresse du mini PC sur le réseau local, pour les liens à envoyer (null si inconnue). */
  lanHost: string | null;
}

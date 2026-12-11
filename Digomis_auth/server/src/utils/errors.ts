export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const badRequest = (msg = 'Requête invalide') => new HttpError(400, msg);
export const unauthorized = (msg = 'Non authentifié') => new HttpError(401, msg);
export const forbidden = (msg = 'Accès refusé') => new HttpError(403, msg);
export const notFound = (msg = 'Introuvable') => new HttpError(404, msg);
export const conflict = (msg = 'Conflit') => new HttpError(409, msg);

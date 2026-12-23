import type { ErrorRequestHandler } from 'express';
import { ErreurPaie } from '@openpayfit/paie';
import { ZodError } from 'zod';

/** Erreur métier portant un statut HTTP et un message destiné à l'utilisateur. */
export class ErreurHttp extends Error {
  constructor(
    readonly statut: number,
    message: string,
    readonly champs?: Record<string, string>,
  ) {
    super(message);
  }
}

export const introuvable = (quoi: string) => new ErreurHttp(404, `${quoi} introuvable.`);

export const gererErreurs: ErrorRequestHandler = (erreur, _req, res, _next) => {
  if (erreur instanceof ZodError) {
    const champs: Record<string, string> = {};
    for (const probleme of erreur.issues) champs[probleme.path.join('.')] ??= probleme.message;
    res.status(400).json({ erreur: 'Certaines informations sont à corriger.', champs });
    return;
  }
  if (erreur instanceof ErreurHttp) {
    res.status(erreur.statut).json({ erreur: erreur.message, champs: erreur.champs });
    return;
  }
  if (erreur instanceof ErreurPaie) {
    res.status(422).json({ erreur: erreur.message });
    return;
  }
  console.error(erreur);
  res.status(500).json({ erreur: 'Une erreur inattendue est survenue.' });
};

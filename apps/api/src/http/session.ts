import crypto from 'node:crypto';
import { promisify } from 'node:util';
import type { Request, RequestHandler, Response } from 'express';
import type { Base } from '../bd/base';
import { ErreurHttp } from './erreurs';

const scrypt = promisify(crypto.scrypt) as (
  motDePasse: string,
  sel: Buffer,
  longueur: number,
) => Promise<Buffer>;

const COOKIE = 'session';
const DUREE_MS = 7 * 24 * 3600 * 1000;

export async function hacherMotDePasse(motDePasse: string): Promise<string> {
  const sel = crypto.randomBytes(16);
  const cle = await scrypt(motDePasse, sel, 64);
  return `scrypt$${sel.toString('base64')}$${cle.toString('base64')}`;
}

export async function verifierMotDePasse(motDePasse: string, empreinte: string): Promise<boolean> {
  const [, sel, cle] = empreinte.split('$');
  if (!sel || !cle) return false;
  const attendue = Buffer.from(cle, 'base64');
  const obtenue = await scrypt(motDePasse, Buffer.from(sel, 'base64'), attendue.length);
  return crypto.timingSafeEqual(attendue, obtenue);
}

export const hacherJeton = (jeton: string) =>
  crypto.createHash('sha256').update(jeton).digest('hex');

function lireCookie(req: Request): string | undefined {
  for (const morceau of (req.headers.cookie ?? '').split(';')) {
    const [nom, ...valeur] = morceau.trim().split('=');
    if (nom === COOKIE) return valeur.join('=');
  }
  return undefined;
}

/** Ouvre une session : seul un condensat du jeton est conservé en base (ADR-0005). */
export async function ouvrirSession(
  bd: Base,
  res: Response,
  utilisateurId: string,
  secure: boolean,
) {
  const jeton = crypto.randomBytes(32).toString('base64url');
  await bd
    .insertInto('session')
    .values({
      jetonHache: hacherJeton(jeton),
      utilisateurId,
      expireLe: new Date(Date.now() + DUREE_MS).toISOString(),
    })
    .execute();
  res.cookie(COOKIE, jeton, {
    httpOnly: true,
    sameSite: 'strict',
    secure,
    maxAge: DUREE_MS,
    path: '/',
  });
}

export async function fermerSession(bd: Base, req: Request, res: Response) {
  const jeton = lireCookie(req);
  if (jeton) await bd.deleteFrom('session').where('jetonHache', '=', hacherJeton(jeton)).execute();
  res.clearCookie(COOKIE, { path: '/' });
}

/** Exige une session valide et expose l'identifiant de l'utilisateur dans `res.locals`. */
export function exigerSession(bd: Base): RequestHandler {
  return async (req, res, next) => {
    const jeton = lireCookie(req);
    const session = jeton
      ? await bd
          .selectFrom('session')
          .select(['utilisateurId', 'expireLe'])
          .where('jetonHache', '=', hacherJeton(jeton))
          .executeTakeFirst()
      : undefined;
    if (!session || session.expireLe < new Date().toISOString()) {
      throw new ErreurHttp(401, 'Votre session a expiré. Merci de vous reconnecter.');
    }
    res.locals.utilisateurId = session.utilisateurId;
    next();
  };
}

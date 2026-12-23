import nodemailer from 'nodemailer';

export interface Courriel {
  a: string;
  sujet: string;
  texte: string;
}

/** Envoi de courriels. L'application ne dépend que de cette interface (ADR-0010). */
export interface Messagerie {
  envoyer(courriel: Courriel): Promise<void>;
}

/** Envoi par un serveur SMTP, celui de l'hébergeur ou de l'association. */
export function messagerieSmtp(url: string, expediteur: string): Messagerie {
  const transport = nodemailer.createTransport(url);
  return {
    async envoyer({ a, sujet, texte }) {
      await transport.sendMail({ from: expediteur, to: a, subject: sujet, text: texte });
    },
  };
}

/**
 * Sans serveur SMTP configuré, rien n'est envoyé : le courriel est écrit dans le journal
 * du serveur, ce qui suffit en développement et pour une installation personnelle.
 */
export const messagerieJournal: Messagerie = {
  envoyer({ a, sujet, texte }) {
    console.info(`[courriel non envoyé] À : ${a}\nObjet : ${sujet}\n\n${texte}\n`);
    return Promise.resolve();
  },
};

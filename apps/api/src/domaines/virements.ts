import { libellePeriode } from '@openpayfit/paie';
import type { Centimes, Periode } from '@openpayfit/paie';

/**
 * Ordre de virements SEPA au format ISO 20022 « pain.001.001.03 », celui que les
 * banques françaises acceptent en remise de fichier (SPEC-0004, PAIE-VIR-001).
 */

export interface OrdreDeVirements {
  /** Identifiant de la paie validée : il rend la remise reconnaissable par la banque. */
  reference: string;
  periode: Periode;
  /** Date d'exécution demandée, « AAAA-MM-JJ ». */
  dateExecution: string;
  /** Horodatage de création du fichier, ISO 8601. */
  creeLe: string;
  donneur: { nom: string; iban: string };
  virements: Array<{ reference: string; nom: string; iban: string; montant: Centimes }>;
}

const echapper = (texte: string) =>
  texte.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Le jeu de caractères SEPA se limite aux lettres non accentuées, aux chiffres et à
 * quelques signes : un nom accentué serait rejeté par certaines banques.
 */
export function texteSepa(texte: string, longueur: number): string {
  return texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/[^A-Za-z0-9/?:().,+ -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, longueur);
}

/** Montant décimal à point, sans séparateur de milliers. */
const decimal = (centimes: Centimes) =>
  `${Math.floor(centimes / 100)}.${String(centimes % 100).padStart(2, '0')}`;

const identifiant = (valeur: string) => valeur.replace(/[^A-Za-z0-9]/g, '').slice(0, 35);

export function genererVirements(ordre: OrdreDeVirements): string {
  const total = ordre.virements.reduce((somme, virement) => somme + virement.montant, 0);
  const motif = texteSepa(`Salaire ${libellePeriode(ordre.periode)}`, 140);
  const transactions = ordre.virements
    .map(
      (virement) => `      <CdtTrfTxInf>
        <PmtId><EndToEndId>${identifiant(virement.reference)}</EndToEndId></PmtId>
        <Amt><InstdAmt Ccy="EUR">${decimal(virement.montant)}</InstdAmt></Amt>
        <Cdtr><Nm>${echapper(texteSepa(virement.nom, 70))}</Nm></Cdtr>
        <CdtrAcct><Id><IBAN>${virement.iban}</IBAN></Id></CdtrAcct>
        <RmtInf><Ustrd>${echapper(motif)}</Ustrd></RmtInf>
      </CdtTrfTxInf>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.03">
  <CstmrCdtTrfInitn>
    <GrpHdr>
      <MsgId>${identifiant(ordre.reference)}</MsgId>
      <CreDtTm>${ordre.creeLe.slice(0, 19)}</CreDtTm>
      <NbOfTxs>${ordre.virements.length}</NbOfTxs>
      <CtrlSum>${decimal(total)}</CtrlSum>
      <InitgPty><Nm>${echapper(texteSepa(ordre.donneur.nom, 70))}</Nm></InitgPty>
    </GrpHdr>
    <PmtInf>
      <PmtInfId>${identifiant(`${ordre.reference}1`)}</PmtInfId>
      <PmtMtd>TRF</PmtMtd>
      <NbOfTxs>${ordre.virements.length}</NbOfTxs>
      <CtrlSum>${decimal(total)}</CtrlSum>
      <PmtTpInf>
        <SvcLvl><Cd>SEPA</Cd></SvcLvl>
        <CtgyPurp><Cd>SALA</Cd></CtgyPurp>
      </PmtTpInf>
      <ReqdExctnDt>${ordre.dateExecution}</ReqdExctnDt>
      <Dbtr><Nm>${echapper(texteSepa(ordre.donneur.nom, 70))}</Nm></Dbtr>
      <DbtrAcct><Id><IBAN>${ordre.donneur.iban}</IBAN></Id></DbtrAcct>
      <DbtrAgt><FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId></DbtrAgt>
      <ChrgBr>SLEV</ChrgBr>
${transactions}
    </PmtInf>
  </CstmrCdtTrfInitn>
</Document>
`;
}

import { useId } from 'react';
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import styles from './ui.module.css';

const classes = (...noms: Array<string | false | undefined>) => noms.filter(Boolean).join(' ');

interface PropsBouton extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: 'principal' | 'secondaire' | 'discret';
  enCours?: boolean;
}

export function Bouton({
  variante = 'principal',
  enCours,
  children,
  disabled,
  ...reste
}: PropsBouton) {
  return (
    <button
      type="button"
      className={classes(styles.bouton, styles[variante])}
      disabled={disabled || enCours}
      aria-busy={enCours || undefined}
      {...reste}
    >
      {children}
    </button>
  );
}

interface PropsChamp extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  libelle: string;
  aide?: ReactNode;
  erreur?: string;
  /** Unité affichée à droite de la saisie : « € », « % », « h ». */
  unite?: string;
  onChange: (valeur: string) => void;
}

export function Champ({ libelle, aide, erreur, unite, onChange, className, ...reste }: PropsChamp) {
  const id = useId();
  const description = [aide && `${id}-aide`, erreur && `${id}-erreur`].filter(Boolean).join(' ');
  return (
    <div className={classes(styles.champ, className)}>
      <label htmlFor={id}>{libelle}</label>
      <div className={classes(styles.saisie, erreur && styles.enErreur)}>
        <input
          id={id}
          aria-invalid={erreur ? true : undefined}
          aria-describedby={description || undefined}
          onChange={(evenement) => onChange(evenement.target.value)}
          {...reste}
        />
        {unite && <span aria-hidden="true">{unite}</span>}
      </div>
      {erreur && (
        <p id={`${id}-erreur`} className={styles.erreur} role="alert">
          {erreur}
        </p>
      )}
      {aide && (
        <p id={`${id}-aide`} className={styles.aide}>
          {aide}
        </p>
      )}
    </div>
  );
}

interface PropsSegments<T extends string> {
  libelle: string;
  valeur: T;
  options: ReadonlyArray<{ valeur: T; libelle: string }>;
  aide?: ReactNode;
  onChange: (valeur: T) => void;
}

/** Choix exclusif entre quelques options, présenté comme des boutons accolés. */
export function Segments<T extends string>({
  libelle,
  valeur,
  options,
  aide,
  onChange,
}: PropsSegments<T>) {
  const nom = useId();
  return (
    <fieldset className={styles.champ}>
      <legend>{libelle}</legend>
      <div className={styles.segments}>
        {options.map((option) => (
          <label key={option.valeur} className={classes(option.valeur === valeur && styles.choisi)}>
            <input
              type="radio"
              name={nom}
              checked={option.valeur === valeur}
              onChange={() => onChange(option.valeur)}
            />
            {option.libelle}
          </label>
        ))}
      </div>
      {aide && <p className={styles.aide}>{aide}</p>}
    </fieldset>
  );
}

interface PropsCase {
  libelle: string;
  aide?: ReactNode;
  cochee: boolean;
  onChange: (cochee: boolean) => void;
}

export function Case({ libelle, aide, cochee, onChange }: PropsCase) {
  return (
    <label className={styles.case}>
      <input
        type="checkbox"
        checked={cochee}
        onChange={(evenement) => onChange(evenement.target.checked)}
      />
      <span>
        {libelle}
        {aide && <small>{aide}</small>}
      </span>
    </label>
  );
}

export function Carte({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={classes(styles.carte, className)}>{children}</section>;
}

export function Message({
  ton = 'info',
  children,
}: {
  ton?: 'info' | 'alerte' | 'succes';
  children: ReactNode;
}) {
  return (
    <p
      className={classes(styles.message, styles[ton])}
      role={ton === 'alerte' ? 'alert' : 'status'}
    >
      {children}
    </p>
  );
}

export function Chargement() {
  return (
    <p className={styles.chargement} role="status">
      Chargement…
    </p>
  );
}

/** Groupe de champs d'un formulaire, avec un titre et une phrase d'explication. */
export function Section({
  titre,
  intro,
  children,
}: {
  titre: string;
  intro?: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.section}>
      <div className={styles.sectionTitre}>
        <h2>{titre}</h2>
        {intro && <p>{intro}</p>}
      </div>
      <div className={styles.grille}>{children}</div>
    </div>
  );
}

export { styles as ui };

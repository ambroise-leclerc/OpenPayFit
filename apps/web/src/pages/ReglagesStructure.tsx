import { Carte, ui } from '../ui/ui';
import { FormulaireStructure } from './FormulaireStructure';

export function ReglagesStructure() {
  return (
    <>
      <div className={ui.entete}>
        <div>
          <h1>Votre structure</h1>
          <p>
            Les changements s’appliquent aux prochaines paies ; les bulletins déjà validés ne
            bougent pas.
          </p>
        </div>
      </div>
      <Carte>
        <FormulaireStructure libelleAction="Enregistrer" />
      </Carte>
    </>
  );
}

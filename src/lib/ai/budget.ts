import { roundUsd } from "./pricing";

/**
 * Garde-fou de dépense : refuse tout appel dont le coût estimé ferait dépasser le plafond.
 * Le même principe servira au plafond journalier de l'application (brief 6.7).
 */
export class BudgetGuard {
  private spent = 0;

  constructor(readonly capUsd: number) {
    if (!(capUsd >= 0)) throw new Error("Plafond de dépense invalide");
  }

  get spentUsd() {
    return roundUsd(this.spent);
  }

  get remainingUsd() {
    return roundUsd(Math.max(0, this.capUsd - this.spent));
  }

  /** true si l'appel peut être lancé sans risquer de dépasser le plafond. */
  canSpend(estimateUsd: number): boolean {
    return this.spent + estimateUsd <= this.capUsd + 1e-9;
  }

  record(actualUsd: number) {
    this.spent += Math.max(0, actualUsd);
  }
}

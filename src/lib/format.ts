/** Formate un montant en FCFA, ex. 9900 -> "9 900 FCFA". */
export function formatFcfa(amount: number): string {
  const n = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(amount);
  // Intl utilise une espace fine insécable ; on la normalise pour un affichage stable.
  return `${n.replace(/ | /g, " ")} FCFA`;
}

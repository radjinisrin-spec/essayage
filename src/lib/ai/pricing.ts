/**
 * Prix et identifiants de modèles VÉRIFIÉS dans la documentation officielle le 10/12/2026.
 * Ils changent vite : revérifier avant chaque mise en production.
 *
 * - FASHN v1.6 via fal : https://fal.ai/models/fal-ai/fashn/tryon/v1.6/llms.txt
 *     0,075 $ par génération. FASHN : « Failed predictions do not consume credits ».
 * - Nano Banana 2.1 (Google) : https://aistudio.google.com/docs/pricing
 *     modèle `gemini-nano-banana-2.1` ; entrée 1,50 $/M jetons ; sortie image 30 $/M jetons
 *     (= 0,0336 $ par image 1K, 1120 jetons) ; Batch = moitié prix (0,0168 $).
 *     Niveau payant : données NON utilisées pour améliorer les produits Google.
 * - GPT-Image-2.6 Flare (OpenAI) : https://developers.openai.com/api/docs/models/gpt-image-2.6-flare
 *     entrée image 8 $/M, entrée texte 5 $/M, sortie image 30 $/M jetons. Coût réel calculé
 *     à partir du champ `usage` de la réponse ; le nombre de jetons par qualité n'est pas publié
 *     en clair, d'où une estimation prudente avant l'appel.
 */
export const PRICING = {
  verifiedOn: "2026-12-10",
  fashnFal: { endpoint: "fal-ai/fashn/tryon/v1.6", perImageUsd: 0.075 },
  gemini: {
    model: "gemini-nano-banana-2.1",
    apiRevision: "2026-05-20",
    inputUsdPerMTokens: 1.5,
    outputImageUsdPerMTokens: 30,
    outputTokens1K: 1120,
    /** Hypothèse prudente de jetons par image d'entrée (non publiée pour ce modèle). */
    assumedInputTokensPerImage: 1290,
  },
  openai: {
    model: "gpt-image-2.6-flare",
    imageInputUsdPerMTokens: 8,
    textInputUsdPerMTokens: 5,
    imageOutputUsdPerMTokens: 30,
    /** Estimations prudentes (avant appel) par image 1024x1536, entrées comprises. */
    estimatedUsdByQuality: { low: 0.03, medium: 0.08 } as Record<string, number>,
  },
} as const;

export function roundUsd(n: number): number {
  return Math.round(n * 10000) / 10000;
}

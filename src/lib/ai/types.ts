/**
 * Interface unique pour tous les moteurs d'image (voir brief 6.4).
 * Changer de moteur = ajouter une implémentation, sans toucher au reste de l'application.
 */

export type GarmentCategory = "haut" | "bas" | "robe" | "ensemble" | "autre";

export interface ImageData {
  data: Buffer;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
}

export interface TryOnRequest {
  personImage: ImageData;
  /** 1re image = vue de face principale ; les suivantes = autres angles (si le moteur les accepte). */
  garmentImages: ImageData[];
  category: GarmentCategory;
  /** Description libre du vêtement (aide les moteurs « à consigne » comme Gemini / GPT). */
  garmentDescription?: string;
  options?: Record<string, string | number | boolean>;
  signal?: AbortSignal;
}

export interface ImageResult {
  image: ImageData;
  provider: string;
  model: string;
  costUsd: number;
  /** true si le coût vient de la facturation réelle renvoyée par l'API ; false = estimation. */
  costIsExact: boolean;
  durationMs: number;
  providerRequestId?: string;
}

export interface ImageProvider {
  readonly id: string;
  readonly label: string;
  readonly model: string;
  /** Nombre maximal d'images du vêtement acceptées en entrée. */
  readonly maxGarmentImages: number;
  /** Estimation AVANT l'appel (sert au garde-fou budgétaire). Toujours prudente (arrondie vers le haut). */
  estimateTryOnCostUsd(req: Pick<TryOnRequest, "garmentImages" | "options">): number;
  generateTryOn(req: TryOnRequest): Promise<ImageResult>;
}

export type ProviderErrorKind =
  | "config" // clé manquante…
  | "timeout"
  | "network"
  | "rate_limit"
  | "rejected_input" // photo refusée (format, contenu)
  | "safety" // filtre de sécurité du fournisseur
  | "provider"; // erreur du fournisseur

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly kind: ProviderErrorKind,
    /** Coût probablement facturé malgré l'échec (0 si non facturé). */
    readonly billedUsd = 0,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ProviderError";
  }

  /** On ne réessaie que si rien n'a été facturé : jamais de double facturation. */
  get retryable(): boolean {
    return this.billedUsd === 0 && (this.kind === "network" || this.kind === "rate_limit");
  }
}

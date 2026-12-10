import { fashnFalProvider } from "./providers/fashn-fal";
import { geminiProvider } from "./providers/gemini";
import { mockProvider } from "./providers/mock";
import { openaiProvider } from "./providers/openai";
import type { ImageProvider } from "./types";

/**
 * Une « variante » = un moteur + ses réglages + le nombre d'images du vêtement envoyées.
 * C'est ce qu'on compare dans le banc d'essai de la phase 1.
 */
export interface EngineVariant {
  id: string;
  label: string;
  provider: ImageProvider;
  options: Record<string, string | number | boolean>;
  /** "single" = 1 photo du vêtement ; "multi" = toutes les photos (plusieurs angles). */
  garmentMode: "single" | "multi";
}

export interface ProviderKeys {
  FAL_KEY?: string;
  GEMINI_API_KEY?: string;
  OPENAI_API_KEY?: string;
}

export function buildVariants(keys: ProviderKeys, fetchImpl?: typeof fetch): EngineVariant[] {
  const fashn = fashnFalProvider({ apiKey: keys.FAL_KEY, fetchImpl });
  const nano = geminiProvider({ apiKey: keys.GEMINI_API_KEY, fetchImpl });
  const gpt = openaiProvider({ apiKey: keys.OPENAI_API_KEY, fetchImpl });
  return [
    {
      id: "fashn",
      label: "FASHN v1.6 — 1 photo",
      provider: fashn,
      options: { mode: "balanced" },
      garmentMode: "single",
    },
    { id: "nano", label: "Nano Banana 2.1 — 1 photo", provider: nano, options: {}, garmentMode: "single" },
    {
      id: "nano-multi",
      label: "Nano Banana 2.1 — plusieurs angles",
      provider: nano,
      options: {},
      garmentMode: "multi",
    },
    {
      id: "gpt-low",
      label: "GPT Image 2.6 Flare (basse) — 1 photo",
      provider: gpt,
      options: { quality: "low" },
      garmentMode: "single",
    },
    {
      id: "gpt-medium",
      label: "GPT Image 2.6 Flare (moyenne) — 1 photo",
      provider: gpt,
      options: { quality: "medium" },
      garmentMode: "single",
    },
    {
      id: "gpt-low-multi",
      label: "GPT Image 2.6 Flare (basse) — plusieurs angles",
      provider: gpt,
      options: { quality: "low" },
      garmentMode: "multi",
    },
    { id: "simulation", label: "Simulation (gratuit)", provider: mockProvider(), options: {}, garmentMode: "single" },
  ];
}

export const DEFAULT_VARIANTS = ["fashn", "nano", "nano-multi", "gpt-low", "gpt-medium", "gpt-low-multi"];

import { errorFromResponse, fetchWithTimeout, fromBase64 } from "../http";
import { PRICING, roundUsd } from "../pricing";
import { tryOnPrompt } from "../prompts";
import { type ImageProvider, ProviderError, type TryOnRequest } from "../types";

const P = PRICING.gemini;

type InteractionResponse = {
  id?: string;
  output_image?: { data?: string; mime_type?: string };
  steps?: { type?: string; content?: { type?: string; data?: string; mime_type?: string; text?: string }[] }[];
  usage?: Record<string, unknown>;
};

/** Extrait l'image de la réponse « interactions » (format documenté le 10/12/2026). */
export function extractGeminiImage(json: InteractionResponse) {
  if (json.output_image?.data) return fromBase64(json.output_image.data, json.output_image.mime_type);
  for (const step of json.steps ?? []) {
    if (step.type !== "model_output") continue;
    for (const c of step.content ?? []) {
      if (c.type === "image" && c.data) return fromBase64(c.data, c.mime_type);
    }
  }
  return null;
}

function num(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

/**
 * Coût à partir du champ `usage` si l'API le renvoie (noms de champs non documentés dans la page
 * image : on essaie les noms courants), sinon estimation à partir des tarifs publiés.
 */
export function geminiCost(usage: Record<string, unknown> | undefined, inputImages: number) {
  const inTok = num(usage?.total_input_tokens) ?? num(usage?.input_tokens) ?? num(usage?.prompt_token_count);
  const outTok = num(usage?.total_output_tokens) ?? num(usage?.output_tokens) ?? num(usage?.candidates_token_count);
  const estIn = inputImages * P.assumedInputTokensPerImage + 300;
  const cost =
    ((inTok ?? estIn) * P.inputUsdPerMTokens + (outTok ?? P.outputTokens1K) * P.outputImageUsdPerMTokens) / 1e6;
  return { costUsd: roundUsd(cost), exact: inTok !== undefined && outTok !== undefined };
}

/**
 * Nano Banana 2.1 (Google Gemini API), en édition multi-images.
 * Jusqu'à 10 images d'objets + 4 de personnages par requête (doc officielle).
 */
export function geminiProvider(opts: { apiKey?: string; fetchImpl?: typeof fetch; model?: string }): ImageProvider {
  const model = opts.model ?? P.model;
  return {
    id: "nano",
    label: "Nano Banana 2.1 (Google)",
    model,
    maxGarmentImages: 6,
    estimateTryOnCostUsd: (req) => geminiCost(undefined, 1 + req.garmentImages.length).costUsd,
    async generateTryOn(req: TryOnRequest) {
      if (!opts.apiKey) throw new ProviderError("GEMINI_API_KEY manquante", "config");
      const garments = req.garmentImages.slice(0, 6);
      const started = Date.now();
      const img = (i: { data: Buffer; mimeType: string }) => ({
        type: "image",
        mime_type: i.mimeType,
        data: i.data.toString("base64"),
      });
      const res = await fetchWithTimeout(
        "https://generativelanguage.googleapis.com/v1beta/interactions",
        {
          method: "POST",
          headers: {
            "x-goog-api-key": opts.apiKey,
            "Content-Type": "application/json",
            "Api-Revision": P.apiRevision,
          },
          body: JSON.stringify({
            model,
            input: [
              {
                type: "text",
                text: tryOnPrompt({
                  category: req.category,
                  garmentImageCount: garments.length,
                  description: req.garmentDescription,
                }),
              },
              img(req.personImage),
              ...garments.map(img),
            ],
            response_format: { type: "image", aspect_ratio: "3:4", image_size: "1K" },
          }),
          signal: req.signal,
        },
        opts.fetchImpl,
      );
      if (!res.ok) throw await errorFromResponse(res, "gemini");
      const json = (await res.json()) as InteractionResponse;
      const { costUsd, exact } = geminiCost(json.usage, 1 + garments.length);
      const image = extractGeminiImage(json);
      if (!image) {
        // Réponse sans image (souvent un refus de sécurité) : les jetons d'entrée sont facturés.
        const text = json.steps?.flatMap((s) => s.content ?? []).find((c) => c.text)?.text ?? "";
        const inputOnly = geminiCost({ ...json.usage, total_output_tokens: 0 }, 1 + garments.length).costUsd;
        throw new ProviderError(`gemini : aucune image renvoyée. ${text.slice(0, 200)}`, "safety", inputOnly);
      }
      return {
        image,
        provider: "google",
        model,
        costUsd,
        costIsExact: exact,
        durationMs: Date.now() - started,
        providerRequestId: json.id,
      };
    },
  };
}

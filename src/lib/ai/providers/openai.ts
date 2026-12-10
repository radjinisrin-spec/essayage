import { errorFromResponse, fetchWithTimeout, fromBase64 } from "../http";
import { PRICING, roundUsd } from "../pricing";
import { tryOnPrompt } from "../prompts";
import { type ImageProvider, ProviderError, type TryOnRequest } from "../types";

const P = PRICING.openai;

type Usage = {
  input_tokens?: number;
  output_tokens?: number;
  input_tokens_details?: { image_tokens?: number; text_tokens?: number };
};

export function openaiCost(usage: Usage | undefined, quality: string) {
  if (!usage || typeof usage.output_tokens !== "number") {
    return { costUsd: P.estimatedUsdByQuality[quality] ?? P.estimatedUsdByQuality.medium, exact: false };
  }
  const img = usage.input_tokens_details?.image_tokens ?? usage.input_tokens ?? 0;
  const txt = usage.input_tokens_details?.text_tokens ?? 0;
  const cost =
    (img * P.imageInputUsdPerMTokens +
      txt * P.textInputUsdPerMTokens +
      usage.output_tokens * P.imageOutputUsdPerMTokens) /
    1e6;
  return { costUsd: roundUsd(cost), exact: true };
}

/** GPT-Image-2.6 Flare (OpenAI), endpoint /v1/images/edits avec plusieurs images d'entrée. */
export function openaiProvider(opts: { apiKey?: string; fetchImpl?: typeof fetch; model?: string }): ImageProvider {
  const model = opts.model ?? P.model;
  return {
    id: "gpt",
    label: "GPT Image 2.6 Flare (OpenAI)",
    model,
    maxGarmentImages: 6,
    estimateTryOnCostUsd: (req) => openaiCost(undefined, String(req.options?.quality ?? "low")).costUsd,
    async generateTryOn(req: TryOnRequest) {
      if (!opts.apiKey) throw new ProviderError("OPENAI_API_KEY manquante", "config");
      const quality = String(req.options?.quality ?? "low");
      const garments = req.garmentImages.slice(0, 6);
      const form = new FormData();
      form.append("model", model);
      form.append(
        "prompt",
        tryOnPrompt({
          category: req.category,
          garmentImageCount: garments.length,
          description: req.garmentDescription,
        }),
      );
      const ext = (m: string) => m.split("/")[1];
      form.append(
        "image[]",
        new Blob([new Uint8Array(req.personImage.data)], { type: req.personImage.mimeType }),
        `person.${ext(req.personImage.mimeType)}`,
      );
      garments.forEach((g, i) =>
        form.append(
          "image[]",
          new Blob([new Uint8Array(g.data)], { type: g.mimeType }),
          `garment-${i + 1}.${ext(g.mimeType)}`,
        ),
      );
      form.append("quality", quality);
      form.append("size", "1024x1536");
      form.append("output_format", "jpeg");
      form.append("n", "1");

      const started = Date.now();
      const res = await fetchWithTimeout(
        "https://api.openai.com/v1/images/edits",
        { method: "POST", headers: { Authorization: `Bearer ${opts.apiKey}` }, body: form, signal: req.signal },
        opts.fetchImpl,
      );
      if (!res.ok) throw await errorFromResponse(res, "openai");
      const json = (await res.json()) as { data?: { b64_json?: string }[]; usage?: Usage };
      const b64 = json.data?.[0]?.b64_json;
      if (!b64) throw new ProviderError("openai : aucune image renvoyée", "provider");
      const { costUsd, exact } = openaiCost(json.usage, quality);
      return {
        image: fromBase64(b64, "image/jpeg"),
        provider: "openai",
        model,
        costUsd,
        costIsExact: exact,
        durationMs: Date.now() - started,
        providerRequestId: res.headers.get("x-request-id") ?? undefined,
      };
    },
  };
}

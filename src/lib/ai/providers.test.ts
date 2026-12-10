import { describe, expect, it, vi } from "vitest";
import { BudgetGuard } from "./budget";
import { fashnFalProvider } from "./providers/fashn-fal";
import { extractGeminiImage, geminiCost, geminiProvider } from "./providers/gemini";
import { openaiCost, openaiProvider } from "./providers/openai";
import { ProviderError, type TryOnRequest } from "./types";

const PNG = Buffer.from("fake-image-bytes");
const req: TryOnRequest = {
  personImage: { data: PNG, mimeType: "image/jpeg" },
  garmentImages: [
    { data: PNG, mimeType: "image/jpeg" },
    { data: PNG, mimeType: "image/jpeg" },
  ],
  category: "robe",
  garmentDescription: "robe wax",
};

function fakeFetch(response: Response | (() => Response)) {
  return vi.fn<typeof fetch>(async () => (typeof response === "function" ? response() : response));
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

describe("FASHN via fal", () => {
  it("envoie le bon format (catégorie traduite, 1 seule image du vêtement, sync_mode) et lit l'image", async () => {
    const out = `data:image/jpeg;base64,${Buffer.from("result").toString("base64")}`;
    const f = fakeFetch(json({ images: [{ url: out }] }, 200, { "x-fal-request-id": "req-1" }));
    const p = fashnFalProvider({ apiKey: "k", fetchImpl: f as unknown as typeof fetch });
    const r = await p.generateTryOn(req);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://fal.run/fal-ai/fashn/tryon/v1.6");
    expect((init!.headers as Record<string, string>).Authorization).toBe("Key k");
    const body = JSON.parse(init!.body as string);
    expect(body.category).toBe("one-pieces");
    expect(body.sync_mode).toBe(true);
    expect(body.garment_image).toMatch(/^data:image\/jpeg;base64,/);
    expect(r.image.data.toString()).toBe("result");
    expect(r.costUsd).toBe(0.075);
    expect(r.providerRequestId).toBe("req-1");
  });

  it("refuse de partir sans clé, et classe les erreurs HTTP", async () => {
    await expect(fashnFalProvider({}).generateTryOn(req)).rejects.toMatchObject({ kind: "config" });
    const p = (res: Response) =>
      fashnFalProvider({ apiKey: "k", fetchImpl: fakeFetch(res) as unknown as typeof fetch });
    await expect(p(new Response("nope", { status: 429 })).generateTryOn(req)).rejects.toMatchObject({
      kind: "rate_limit",
    });
    await expect(p(new Response("content moderation", { status: 422 })).generateTryOn(req)).rejects.toMatchObject({
      kind: "safety",
    });
    await expect(p(new Response("bad image", { status: 400 })).generateTryOn(req)).rejects.toMatchObject({
      kind: "rejected_input",
    });
  });
});

describe("Nano Banana 2.1 (Gemini)", () => {
  it("envoie la consigne + la personne + toutes les vues du vêtement, et lit l'image", async () => {
    const f = fakeFetch(
      json({
        id: "int-1",
        steps: [
          {
            type: "model_output",
            content: [{ type: "image", mime_type: "image/png", data: Buffer.from("ok").toString("base64") }],
          },
        ],
      }),
    );
    const p = geminiProvider({ apiKey: "g", fetchImpl: f as unknown as typeof fetch });
    const r = await p.generateTryOn(req);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
    const headers = init!.headers as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe("g");
    expect(headers["Api-Revision"]).toBe("2026-05-20");
    const body = JSON.parse(init!.body as string);
    expect(body.model).toBe("gemini-nano-banana-2.1");
    expect(body.input.map((i: { type: string }) => i.type)).toEqual(["text", "image", "image", "image"]);
    expect(body.input[0].text).toContain("Images 2 to 3");
    expect(body.response_format).toEqual({ type: "image", aspect_ratio: "3:4", image_size: "1K" });
    expect(r.image).toEqual({ data: Buffer.from("ok"), mimeType: "image/png" });
    expect(r.providerRequestId).toBe("int-1");
    expect(r.costIsExact).toBe(false);
  });

  it("calcule le coût exact quand l'API renvoie les jetons consommés", () => {
    expect(geminiCost({ total_input_tokens: 1000, total_output_tokens: 1120 }, 2)).toEqual({
      costUsd: 0.0351,
      exact: true,
    });
    // sortie seule = 0,0336 $ (prix officiel d'une image 1K)
    expect(geminiCost({ total_input_tokens: 0, total_output_tokens: 1120 }, 0).costUsd).toBe(0.0336);
  });

  it("réponse sans image = refus de sécurité, entrée facturée", async () => {
    const f = fakeFetch(json({ steps: [{ type: "model_output", content: [{ type: "text", text: "I can't help" }] }] }));
    const p = geminiProvider({ apiKey: "g", fetchImpl: f as unknown as typeof fetch });
    const err = (await p.generateTryOn(req).catch((e) => e)) as ProviderError;
    expect(err.kind).toBe("safety");
    expect(err.billedUsd).toBeGreaterThan(0);
    expect(err.retryable).toBe(false);
  });

  it("lit aussi le raccourci output_image", () => {
    expect(
      extractGeminiImage({ output_image: { data: Buffer.from("x").toString("base64"), mime_type: "image/jpeg" } })
        ?.mimeType,
    ).toBe("image/jpeg");
    expect(extractGeminiImage({})).toBeNull();
  });
});

describe("GPT Image 2.6 Flare (OpenAI)", () => {
  it("envoie un formulaire multi-images et calcule le coût à partir de usage", async () => {
    const f = fakeFetch(
      json({
        data: [{ b64_json: Buffer.from("img").toString("base64") }],
        usage: {
          input_tokens: 2000,
          output_tokens: 1000,
          input_tokens_details: { image_tokens: 1800, text_tokens: 200 },
        },
      }),
    );
    const p = openaiProvider({ apiKey: "o", fetchImpl: f as unknown as typeof fetch });
    const r = await p.generateTryOn({ ...req, options: { quality: "low" } });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/images/edits");
    const form = init!.body as FormData;
    expect(form.get("model")).toBe("gpt-image-2.6-flare");
    expect(form.getAll("image[]")).toHaveLength(3);
    expect(form.get("quality")).toBe("low");
    expect(form.get("size")).toBe("1024x1536");
    // 1800×8 + 200×5 + 1000×30 = 45 400 / 1e6
    expect(r.costUsd).toBe(0.0454);
    expect(r.costIsExact).toBe(true);
  });

  it("sans usage : estimation prudente selon la qualité", () => {
    expect(openaiCost(undefined, "low")).toEqual({ costUsd: 0.03, exact: false });
    expect(openaiCost(undefined, "medium").costUsd).toBe(0.08);
  });
});

describe("délais et erreurs réseau", () => {
  it("transforme un délai dépassé en erreur 'timeout'", async () => {
    const slow = vi.fn(
      (_u: string, init?: RequestInit) =>
        new Promise<Response>((_, reject) =>
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))),
        ),
    );
    const { fetchWithTimeout } = await import("./http");
    await expect(
      fetchWithTimeout("https://x", { timeoutMs: 20 }, slow as unknown as typeof fetch),
    ).rejects.toMatchObject({
      kind: "timeout",
    });
  });

  it("ne réessaie jamais une erreur déjà facturée", () => {
    expect(new ProviderError("x", "network").retryable).toBe(true);
    expect(new ProviderError("x", "network", 0.03).retryable).toBe(false);
    expect(new ProviderError("x", "safety").retryable).toBe(false);
  });
});

describe("BudgetGuard", () => {
  it("bloque tout appel qui ferait dépasser le plafond", () => {
    const b = new BudgetGuard(0.2);
    expect(b.canSpend(0.075)).toBe(true);
    b.record(0.075);
    b.record(0.075);
    expect(b.canSpend(0.075)).toBe(false);
    expect(b.canSpend(0.05)).toBe(true);
    expect(b.spentUsd).toBe(0.15);
    expect(b.remainingUsd).toBe(0.05);
    expect(() => new BudgetGuard(-1)).toThrow();
  });
});

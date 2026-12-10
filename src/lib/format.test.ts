import { describe, expect, it } from "vitest";
import { serverEnv } from "./env";
import { formatFcfa } from "./format";

describe("formatFcfa", () => {
  it("affiche les montants en FCFA avec séparateur de milliers", () => {
    expect(formatFcfa(9900)).toBe("9 900 FCFA");
    expect(formatFcfa(20000)).toBe("20 000 FCFA");
    expect(formatFcfa(0)).toBe("0 FCFA");
  });
});

describe("serverEnv", () => {
  it("accepte un environnement vide (Supabase non configuré) avec plafond par défaut", () => {
    expect(serverEnv({})).toEqual({ DAILY_SPEND_CAP_USD: 5 });
  });
  it("traite les valeurs vides comme absentes et lit le plafond", () => {
    const e = serverEnv({ NEXT_PUBLIC_SUPABASE_URL: "", DAILY_SPEND_CAP_USD: "12.5" });
    expect(e.NEXT_PUBLIC_SUPABASE_URL).toBeUndefined();
    expect(e.DAILY_SPEND_CAP_USD).toBe(12.5);
  });
  it("refuse une URL Supabase invalide", () => {
    expect(() => serverEnv({ NEXT_PUBLIC_SUPABASE_URL: "pas-une-url" })).toThrow();
  });
});

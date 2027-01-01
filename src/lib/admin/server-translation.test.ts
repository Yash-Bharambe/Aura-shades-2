import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fillMissingHindi,
  translateEnglishToHindi,
} from "./server-translation";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Azure Hindi translation", () => {
  it("uses Azure Translator v3 with the configured key, region, and endpoint", async () => {
    vi.stubEnv("AZURE_TRANSLATOR_KEY", "test-key");
    vi.stubEnv("AZURE_TRANSLATOR_REGION", "westus-test");
    vi.stubEnv("AZURE_TRANSLATOR_ENDPOINT", "https://azure.example.test/");
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(
        "https://azure.example.test/translate?api-version=3.0&from=en&to=hi"
      );
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Ocp-Apim-Subscription-Key")).toBe(
        "test-key"
      );
      expect(
        new Headers(init?.headers).get("Ocp-Apim-Subscription-Region")
      ).toBe("westus-test");
      expect(JSON.parse(String(init?.body))).toEqual([{ text: "Hello" }]);
      return Response.json([
        { translations: [{ text: "नमस्ते", to: "hi" }] },
      ]);
    });

    await expect(translateEnglishToHindi("Hello", fetcher)).resolves.toBe(
      "नमस्ते"
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("uses the Azure public endpoint when no custom endpoint is configured", async () => {
    vi.stubEnv("AZURE_TRANSLATOR_KEY", "test-key");
    vi.stubEnv("AZURE_TRANSLATOR_REGION", "westus-test");
    vi.stubEnv("AZURE_TRANSLATOR_ENDPOINT", "");
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      expect(String(input)).toBe(
        "https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=en&to=hi"
      );
      return Response.json([
        { translations: [{ text: "नमस्ते", to: "hi" }] },
      ]);
    });

    await expect(translateEnglishToHindi("Hello", fetcher)).resolves.toBe(
      "नमस्ते"
    );
  });

  it("returns no translation and makes no request when either required key is missing", async () => {
    vi.stubEnv("AZURE_TRANSLATOR_KEY", "");
    vi.stubEnv("AZURE_TRANSLATOR_REGION", "westus-test");
    const fetcher = vi.fn<typeof fetch>();
    await expect(translateEnglishToHindi("Hello", fetcher)).resolves.toBeNull();
    expect(fetcher).not.toHaveBeenCalled();

    vi.stubEnv("AZURE_TRANSLATOR_KEY", "test-key");
    vi.stubEnv("AZURE_TRANSLATOR_REGION", "");
    await expect(translateEnglishToHindi("Hello", fetcher)).resolves.toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("returns no translation for Azure errors, timeouts, or empty responses", async () => {
    vi.stubEnv("AZURE_TRANSLATOR_KEY", "test-key");
    vi.stubEnv("AZURE_TRANSLATOR_REGION", "westus-test");
    const unavailableFetcher = vi.fn<typeof fetch>(async () =>
      new Response("unavailable", { status: 503 })
    );
    const failedFetcher = vi.fn<typeof fetch>(async () => {
      throw new DOMException("request timed out", "TimeoutError");
    });
    const emptyFetcher = vi.fn<typeof fetch>(async () =>
      Response.json([{ translations: [{ text: "", to: "hi" }] }])
    );

    await expect(
      translateEnglishToHindi("Hello", unavailableFetcher)
    ).resolves.toBeNull();
    await expect(translateEnglishToHindi("Hello", failedFetcher)).resolves.toBeNull();
    await expect(translateEnglishToHindi("Hello", emptyFetcher)).resolves.toBeNull();
  });
});

describe("admin save-time Hindi fallback", () => {
  it("preserves existing Hindi and safely skips translation when Azure is unavailable", async () => {
    vi.stubEnv("AZURE_TRANSLATOR_KEY", "");
    vi.stubEnv("AZURE_TRANSLATOR_REGION", "");

    await expect(fillMissingHindi("Hello", "मैन्युअल")).resolves.toBe("मैन्युअल");
    await expect(fillMissingHindi("Hello", "")).resolves.toBe("");
    await expect(fillMissingHindi("", "")).resolves.toBe("");
  });
});

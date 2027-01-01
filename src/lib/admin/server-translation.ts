import { splitTranslationText } from "@/lib/admin/translation";

const DEFAULT_AZURE_TRANSLATOR_ENDPOINT =
  "https://api.cognitive.microsofttranslator.com";
const AZURE_REQUEST_TIMEOUT_MS = 1400;

interface AzureTranslationResult {
  translations?: Array<{ text?: string; to?: string }>;
}

export async function translateEnglishToHindi(
  text: string,
  fetcher: typeof fetch = fetch
): Promise<string | null> {
  const key = process.env.AZURE_TRANSLATOR_KEY?.trim();
  const region = process.env.AZURE_TRANSLATOR_REGION?.trim();
  if (!key || !region || !text.trim()) return null;

  const endpoint = (
    process.env.AZURE_TRANSLATOR_ENDPOINT?.trim() ||
    DEFAULT_AZURE_TRANSLATOR_ENDPOINT
  ).replace(/\/+$/, "");
  const chunks = splitTranslationText(text);
  if (!chunks.length) return null;
  const signal = AbortSignal.timeout(AZURE_REQUEST_TIMEOUT_MS);

  const translatedChunks: string[] = [];
  for (const chunk of chunks) {
    if (!chunk.trim()) {
      translatedChunks.push(chunk);
      continue;
    }

    try {
      const response = await fetcher(
        `${endpoint}/translate?api-version=3.0&from=en&to=hi`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Ocp-Apim-Subscription-Key": key,
            "Ocp-Apim-Subscription-Region": region,
          },
          body: JSON.stringify([{ text: chunk }]),
          cache: "no-store",
          signal,
        }
      );
      if (!response.ok) return null;
      const result = (await response.json()) as AzureTranslationResult[];
      const hindiText = result[0]?.translations?.find(
        (translation) => translation.to === "hi"
      )?.text;
      if (typeof hindiText !== "string" || !hindiText.trim()) return null;
      translatedChunks.push(hindiText);
    } catch {
      return null;
    }
  }
  return translatedChunks.join("");
}

export async function fillMissingHindi(
  englishText: string,
  hindiText: string | null | undefined
): Promise<string> {
  const existing = hindiText?.trim() ?? "";
  const source = englishText.trim();
  if (existing || !source || source.length > 20000) return existing;

  return (await translateEnglishToHindi(source)) ?? "";
}

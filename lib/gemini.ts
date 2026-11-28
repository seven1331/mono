export interface GeminiModel {
  id: string;
  label: string;
}

interface RawModel {
  name: string;
  displayName?: string;
  supportedGenerationMethods?: string[];
}

export async function listModels(apiKey: string): Promise<GeminiModel[]> {
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models?pageSize=200",
    { headers: { "x-goog-api-key": apiKey }, cache: "no-store" }
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`${response.status}: ${text.slice(0, 300)}`);
  }

  const data = (await response.json()) as { models?: RawModel[] };

  return (data.models ?? [])
    .filter(
      (model) =>
        model.name.includes("gemini") &&
        model.supportedGenerationMethods?.includes("generateContent")
    )
    .map((model) => ({
      id: model.name.replace("models/", ""),
      label: model.displayName ?? model.name.replace("models/", "")
    }));
}

const SKIP = /(lite|image|tts|live|audio|thinking|exp|preview|robotics|computer|embedding|vision|customtools)/;

const versionOf = (id: string): [number, number] => {
  const match = id.match(/gemini-(\d+)(?:\.(\d+))?/);
  if (!match) return [0, 0];
  return [Number(match[1]), Number(match[2] ?? 0)];
};

export function rankModels(models: GeminiModel[]): string[] {
  const flash = models.map((model) => model.id).filter((id) => id.includes("flash"));
  const stable = flash
    .filter((id) => !SKIP.test(id) && !id.includes("latest"))
    .sort((a, b) => {
      const [aMajor, aMinor] = versionOf(a);
      const [bMajor, bMinor] = versionOf(b);
      return bMajor - aMajor || bMinor - aMinor;
    });
  const latest = flash.filter((id) => id.includes("latest"));
  const rest = flash.filter((id) => !stable.includes(id) && !latest.includes(id));
  const others = models
    .map((model) => model.id)
    .filter((id) => !flash.includes(id));
  return [...stable, ...latest, ...rest, ...others];
}

export function pickDefault(models: GeminiModel[]): string {
  return rankModels(models)[0] ?? "";
}

export class GeminiHttpError extends Error {
  status: number;

  constructor(status: number, body: string) {
    super(`${status}: ${body.slice(0, 400)}`);
    this.status = status;
  }
}

interface GenerateResponse {
  candidates?: {
    finishReason?: string;
    content?: { parts?: { text?: string; thought?: boolean }[] };
  }[];
  promptFeedback?: { blockReason?: string };
}

const describeNetworkError = (error: unknown) => {
  if (error instanceof Error && error.name === "TimeoutError") {
    return "Сеть: превышено время ожидания ответа Google";
  }
  const base = error instanceof Error ? error.message : "неизвестная ошибка";
  const cause = (error as { cause?: { code?: string; message?: string } }).cause;
  return `Сеть: ${base} (${cause?.code ?? cause?.message ?? "нет подробностей"})`;
};

export async function generate(
  apiKey: string,
  modelId: string,
  prompt: string,
  json = false
): Promise<string> {
  let lastNetworkError = "";

  for (let attempt = 0; attempt < 3; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
          },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            ...(json && { generationConfig: { responseMimeType: "application/json" } })
          }),
          signal: AbortSignal.timeout(60000),
          cache: "no-store"
        }
      );
    } catch (error) {
      lastNetworkError = describeNetworkError(error);
      await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
      continue;
    }

    const raw = await response.text();
    if (!response.ok) throw new GeminiHttpError(response.status, raw);

    const data = JSON.parse(raw) as GenerateResponse;
    const candidate = data.candidates?.[0];
    const text = (candidate?.content?.parts ?? [])
      .filter((part) => !part.thought && typeof part.text === "string")
      .map((part) => part.text)
      .join("");

    if (!text.trim()) {
      const reason =
        data.promptFeedback?.blockReason ?? candidate?.finishReason ?? "нет данных";
      throw new Error(`Пустой ответ модели (${reason})`);
    }

    return text;
  }

  throw new Error(lastNetworkError);
}

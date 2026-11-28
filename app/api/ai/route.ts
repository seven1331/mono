import { NextResponse } from "next/server";
import { getUser } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { generate, listModels, rankModels } from "@/lib/gemini";
import { normalizeEdits, numberCode } from "@/lib/edits";
import { normalizeChanges, type Task } from "@/lib/board";

type Mode = "chat" | "code" | "board";

interface HistoryItem {
  role: "user" | "assistant";
  content: string;
}

interface RequestBody {
  prompt?: string;
  code?: string;
  fileName?: string;
  model?: string;
  mode?: Mode;
  history?: HistoryItem[];
  tasks?: Task[];
  now?: string;
}

const isModelProblem = (message: string) =>
  /404|no longer available|not found|not supported|пустой ответ/i.test(message);

const parseJson = (text: string): Record<string, unknown> | null => {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  try {
    const value = JSON.parse(cleaned) as unknown;
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

const historyText = (history: HistoryItem[] | undefined) =>
  (history ?? [])
    .slice(-6)
    .map((item) => `${item.role === "user" ? "Пользователь" : "Ассистент"}: ${item.content.slice(0, 1500)}`)
    .join("\n");

const buildCodePrompt = (body: RequestBody, prompt: string) => {
  const code = body.code ?? "";
  const history = historyText(body.history);

  return `Ты помощник программиста внутри редактора кода. Файл: ${body.fileName || "без имени"}.
Ниже код с номерами строк в формате "N| текст". Номера не входят в код.

${numberCode(code)}

${history ? `История диалога:\n${history}\n\n` : ""}Ответь ТОЛЬКО JSON-объектом вида {"reply": string, "edits": Edit[]}.
reply: ответ пользователю на его языке, коротко и по делу.
edits: предложенные изменения файла. Пустой массив, если пользователь не просил менять код (вопрос, объяснение).
Виды Edit:
{"action":"add","afterLine":N,"text":"..."} вставить text после строки N (0 означает в самое начало файла).
{"action":"change","startLine":A,"endLine":B,"text":"..."} заменить строки A..B на text.
{"action":"delete","startLine":A,"endLine":B} удалить строки A..B.
Номера строк относятся к исходному коду выше, диапазоны не должны пересекаться. В text пиши код без номеров строк и с правильными отступами. Предлагай только те правки, которые нужны для запроса.

Запрос пользователя: ${prompt}`;
};

const buildBoardPrompt = (body: RequestBody, prompt: string) => {
  const tasks = (body.tasks ?? []).map((task) => ({
    id: task.id,
    title: task.title,
    detail: task.detail,
    status: task.status,
    priority: task.priority,
    due: task.due
  }));

  return `Ты планировщик задач для доски проекта. Сейчас: ${body.now ?? "неизвестно"} (локальное время пользователя).
Текущие задачи (JSON): ${JSON.stringify(tasks)}

Ответь ТОЛЬКО JSON-объектом вида {"reply": string, "changes": Change[]}.
reply: короткий ответ пользователю на его языке.
changes: предложенные изменения доски. Пустой массив, если менять доску не нужно.
Виды Change:
{"action":"add","title":"...","detail":"...","status":"Планы|В работе|Готово","priority":"Обычный|Высокий","due":"YYYY-MM-DDTHH:mm или пустая строка"}
{"action":"change","id":"id существующей задачи","title":"...","detail":"...","status":"...","priority":"...","due":"..."} (указывай только меняемые поля)
{"action":"delete","id":"id существующей задачи"}
Используй только существующие id. Срок ставь, только если он понятен из запроса. Не больше 12 изменений.

Запрос пользователя: ${prompt}`;
};

export async function POST(request: Request) {
  const user = await getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!rateLimit(`ai:${user.id}`, 30, 60_000)) {
    return NextResponse.json({ error: "Too many requests. / Слишком много запросов." }, { status: 429 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY не задан в файле .env" },
      { status: 500 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as RequestBody;
  if (typeof body.code === "string" && body.code.length > 120_000) body.code = body.code.slice(0, 120_000);
  if (Array.isArray(body.history)) {
    body.history = body.history.filter((h) => h && typeof h.content === "string" && (h.role === "user" || h.role === "assistant"));
  }
  if (Array.isArray(body.tasks)) body.tasks = body.tasks.slice(0, 500);
  const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 4000) : "";
  if (!prompt) {
    return NextResponse.json({ error: "empty_prompt" }, { status: 400 });
  }

  const mode: Mode = body.mode === "code" || body.mode === "board" ? body.mode : "chat";
  const json = mode !== "chat";

  const fullPrompt =
    mode === "code"
      ? buildCodePrompt(body, prompt)
      : mode === "board"
        ? buildBoardPrompt(body, prompt)
        : body.code
          ? `Ты опытный помощник программиста. Отвечай кратко и по делу на языке вопроса.\n\nКод пользователя:\n\`\`\`\n${body.code}\n\`\`\`\n\nВопрос: ${prompt}`
          : prompt;

  const requested = body.model || process.env.GEMINI_MODEL || "";
  const tried: string[] = [];
  let lastError = "";

  const attempt = async (modelId: string) => {
    tried.push(modelId);
    return generate(apiKey, modelId, fullPrompt, json);
  };

  const respond = (text: string, model: string) => {
    if (!json) return NextResponse.json({ answer: text, model });

    const parsed = parseJson(text);
    if (!parsed) return NextResponse.json({ answer: text, model });

    const reply = typeof parsed.reply === "string" ? parsed.reply : "";

    if (mode === "code") {
      const lineCount = (body.code ?? "").split("\n").length;
      const edits = normalizeEdits(parsed.edits, lineCount);
      return NextResponse.json({
        answer: reply || (edits.length ? "Предлагаю изменения:" : "Готово."),
        edits,
        model
      });
    }

    const changes = normalizeChanges(parsed.changes, body.tasks ?? []);
    return NextResponse.json({
      answer: reply || (changes.length ? "Предлагаю изменения:" : "Готово."),
      changes,
      model
    });
  };

  try {
    if (requested) {
      try {
        return respond(await attempt(requested), requested);
      } catch (error) {
        lastError = error instanceof Error ? error.message : "Неизвестная ошибка";
        if (!isModelProblem(lastError)) throw error;
      }
    }

    const candidates = rankModels(await listModels(apiKey))
      .filter((id) => !tried.includes(id))
      .slice(0, 4);

    for (const modelId of candidates) {
      try {
        return respond(await attempt(modelId), modelId);
      } catch (error) {
        lastError = error instanceof Error ? error.message : "Неизвестная ошибка";
        if (!isModelProblem(lastError)) throw error;
      }
    }

    return NextResponse.json(
      {
        error: `Не нашлось рабочей модели (пробовал: ${tried.join(", ") || "нет"}). ${lastError.slice(0, 300)}`
      },
      { status: 502 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Неизвестная ошибка";
    return NextResponse.json(
      { error: `Ошибка Gemini (${tried[tried.length - 1] ?? "?"}): ${message.slice(0, 400)}` },
      { status: 502 }
    );
  }
}

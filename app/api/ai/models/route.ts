import { NextResponse } from "next/server";
import { getUser } from "@/lib/session";
import { listModels, pickDefault } from "@/lib/gemini";

export async function GET() {
  const user = await getUser();
  if (!user) {
    return NextResponse.json({ error: "Не авторизован", models: [] }, { status: 401 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({
      error: "GEMINI_API_KEY не задан в файле .env",
      models: []
    });
  }

  try {
    const models = await listModels(apiKey);
    return NextResponse.json({
      models,
      defaultModel: process.env.GEMINI_MODEL || pickDefault(models)
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Неизвестная ошибка";
    return NextResponse.json({
      error: `Не удалось получить модели: ${message}`,
      models: []
    });
  }
}

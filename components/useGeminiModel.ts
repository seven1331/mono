"use client";

import { useEffect, useState } from "react";

export interface GeminiModelOption {
  id: string;
  label: string;
}

const STORAGE_KEY = "mono-model";

export function useGeminiModel() {
  const [models, setModels] = useState<GeminiModelOption[]>([]);
  const [model, setModelState] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;

    const load = async () => {
      let saved = "";
      try {
        saved = localStorage.getItem(STORAGE_KEY) ?? "";
      } catch {
        saved = "";
      }

      try {
        const response = await fetch("/api/ai/models");
        const data = (await response.json()) as {
          models?: GeminiModelOption[];
          defaultModel?: string;
          error?: string;
        };
        if (!alive) return;

        const list = data.models ?? [];
        setModels(list);
        setError(data.error ?? "");
        setModelState(
          list.some((item) => item.id === saved) ? saved : data.defaultModel ?? ""
        );
      } catch {
        if (alive) setError("models");
      } finally {
        if (alive) setLoading(false);
      }
    };

    void load();
    return () => {
      alive = false;
    };
  }, []);

  const setModel = (id: string) => {
    setModelState(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      return;
    }
  };

  return { models, model, setModel, loading, error };
}

"use client";

import { Loader2 } from "lucide-react";
import { useI18n } from "@/components/I18nProvider";
import type { GeminiModelOption } from "@/components/useGeminiModel";

interface ModelSelectProps {
  models: GeminiModelOption[];
  value: string;
  onChange: (id: string) => void;
  loading: boolean;
  error: string;
}

export default function ModelSelect({
  models,
  value,
  onChange,
  loading,
  error
}: ModelSelectProps) {
  const { t } = useI18n();
  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-fg/50">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        {t("ai.loadingModels")}
      </div>
    );
  }

  if (error && models.length === 0) {
    return <p className="text-xs leading-5 text-rose-300/90">{error === "models" ? t("ai.modelsError") : error}</p>;
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-fg/50">{t("ai.model")}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-w-0 flex-1 rounded-lg border border-fg/15 bg-base px-2 py-1.5 text-xs text-fg focus:border-fg/60"
      >
        {models.map((item) => (
          <option key={item.id} value={item.id}>
            {item.id}
          </option>
        ))}
      </select>
    </div>
  );
}

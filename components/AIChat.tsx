"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check, Send, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { applyEdits, type CodeEdit } from "@/lib/edits";
import ModelSelect from "@/components/ModelSelect";
import CodeEditPreview from "@/components/CodeEditPreview";
import { useGeminiModel } from "@/components/useGeminiModel";
import { useI18n } from "@/components/I18nProvider";

interface Proposal {
  edits: CodeEdit[];
  baseCode: string;
  fileId: string;
  fileName: string;
  status: "pending" | "applied" | "rejected";
}

interface Message {
  role: "user" | "assistant";
  content: string;
  proposal?: Proposal;
}

interface AIChatProps {
  code: string;
  fileId: string;
  fileName: string;
  onApply: (content: string) => void;
  onClose: () => void;
}

export default function AIChat({ code, fileId, fileName, onApply, onClose }: AIChatProps) {
  const { t } = useI18n();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const gemini = useGeminiModel();

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const setStatus = (index: number, status: Proposal["status"]) =>
    setMessages((prev) =>
      prev.map((message, i) =>
        i === index && message.proposal
          ? { ...message, proposal: { ...message.proposal, status } }
          : message
      )
    );

  const handleApply = (index: number) => {
    const proposal = messages[index]?.proposal;
    if (!proposal || proposal.status !== "pending") return;
    if (proposal.fileId !== fileId || proposal.baseCode !== code) return;
    onApply(applyEdits(code, proposal.edits));
    setStatus(index, "applied");
  };

  const handleSend = async (event: React.FormEvent | null, override?: string) => {
    event?.preventDefault();
    const prompt = (override ?? input).trim();
    if (!prompt || loading) return;

    const history = messages.map(({ role, content }) => ({ role, content }));
    setMessages((prev) => [...prev, { role: "user", content: prompt }]);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          code,
          fileName,
          history,
          mode: "code",
          model: gemini.model
        })
      });
      const data = (await response.json()) as {
        answer?: string;
        error?: string;
        model?: string;
        edits?: CodeEdit[];
      };
      if (data.model && data.model !== gemini.model) gemini.setModel(data.model);

      const edits = data.edits ?? [];
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.answer ?? data.error ?? t("ai.noAnswer"),
          proposal: edits.length
            ? { edits, baseCode: code, fileId, fileName, status: "pending" }
            : undefined
        }
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: t("err.network") }
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full w-[460px] max-w-[100vw] flex-col bg-base">
      <div className="flex items-center justify-between border-b border-fg/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4" />
          <div>
            <p className="font-display text-sm font-semibold">{t("ai.title")}</p>
            <p className="text-xs text-fg/50">{fileName || t("ai.noFile")}</p>
          </div>
        </div>
        <button
          onClick={onClose}
          aria-label={t("common.close")}
          className="rounded-xl p-2 text-fg/70 transition hover:bg-fg/10 hover:text-fg"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="border-b border-fg/10 px-4 py-3">
        <ModelSelect
          models={gemini.models}
          value={gemini.model}
          onChange={gemini.setModel}
          loading={gemini.loading}
          error={gemini.error}
        />
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="space-y-3">
            <p className="rounded-2xl border border-dashed border-fg/20 p-4 text-sm leading-6 text-fg/60">{t("ai.intro")}</p>
            <div className="flex flex-wrap gap-2">
              {(["ai.q1", "ai.q2", "ai.q3", "ai.q4"] as const).map((key) => (
                <button key={key} disabled={!fileId || loading} onClick={() => void handleSend(null, t(key))} className="rounded-full border border-fg/20 px-3 py-1.5 text-xs text-fg/70 transition hover:border-violet-400/60 hover:text-fg disabled:opacity-40">
                  {t(key)}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message, index) => {
          const proposal = message.proposal;
          const stale =
            proposal?.status === "pending" &&
            (proposal.fileId !== fileId || proposal.baseCode !== code);

          return (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                "rounded-2xl px-4 py-3 text-sm",
                message.role === "user"
                  ? "ml-auto max-w-[90%] whitespace-pre-wrap bg-fg text-base"
                  : "border border-fg/20 text-fg/90"
              )}
            >
              <p className="whitespace-pre-wrap">{message.content}</p>

              {proposal && (
                <div className="mt-3 space-y-3">
                  <CodeEditPreview edits={proposal.edits} baseCode={proposal.baseCode} />

                  {proposal.status === "pending" && (
                    <>
                      {stale && (
                        <p className="text-xs leading-5 text-amber-200/90">
                          {t("ai.stale")}
                        </p>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          disabled={stale}
                          onClick={() => handleApply(index)}
                          className="flex items-center justify-center gap-2 rounded-xl bg-fg py-2.5 text-sm font-semibold text-base disabled:opacity-40"
                        >
                          <Check className="h-4 w-4" />
                          {t("ai.confirm")}
                        </button>
                        <button
                          onClick={() => setStatus(index, "rejected")}
                          className="flex items-center justify-center gap-2 rounded-xl border border-fg/25 py-2.5 text-sm hover:bg-fg/10"
                        >
                          <X className="h-4 w-4" />
                          {t("ai.reject")}
                        </button>
                      </div>
                    </>
                  )}

                  {proposal.status === "applied" && (
                    <p className="flex items-center gap-2 text-xs text-emerald-200">
                      <Check className="h-3.5 w-3.5" />
                      {t("ai.applied")}
                    </p>
                  )}
                  {proposal.status === "rejected" && (
                    <p className="text-xs text-fg/45">{t("ai.rejected")}</p>
                  )}
                </div>
              )}
            </motion.div>
          );
        })}

        {loading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex w-fit items-center gap-2 rounded-2xl border border-fg/20 px-4 py-3 text-sm text-fg/70"
          >
            <span className="flex gap-1">
              {[0, 1, 2].map((i) => (
                <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-fg/70" animate={{ y: [0, -5, 0] }} transition={{ repeat: Infinity, duration: 0.8, delay: i * 0.15 }} />
              ))}
            </span>
            {t("ai.thinking")}
          </motion.div>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(event) => void handleSend(event)}
        className="flex items-center gap-2 border-t border-fg/10 p-3"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t("ai.placeholder")}
          maxLength={4000}
          className="min-w-0 flex-1 rounded-xl border border-fg/20 bg-base px-4 py-3 text-sm placeholder:text-fg/40 focus:border-fg"
        />
        <motion.button
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.94 }}
          type="submit"
          disabled={loading}
          aria-label={t("ai.send")}
          className="rounded-xl bg-fg p-3 text-base disabled:opacity-60"
        >
          <Send className="h-4 w-4" />
        </motion.button>
      </form>
    </div>
  );
}

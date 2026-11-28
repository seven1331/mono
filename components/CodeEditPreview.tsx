"use client";

import { cn } from "@/lib/utils";
import { editLines, type CodeEdit } from "@/lib/edits";
import { useI18n } from "@/components/I18nProvider";

interface CodeEditPreviewProps {
  edits: CodeEdit[];
  baseCode: string;
}

const tags = {
  add: { label: "board.chAdd" as const, className: "bg-emerald-400/10 text-emerald-200" },
  change: { label: "board.chEdit" as const, className: "bg-amber-400/10 text-amber-200" },
  delete: { label: "board.chDelete" as const, className: "bg-rose-400/10 text-rose-200" }
};


function Row({ sign, number, text }: { sign: "+" | "-"; number?: number; text: string }) {
  return (
    <div
      className={cn(
        "flex gap-2 px-2 py-0.5",
        sign === "+" ? "bg-emerald-400/10 text-emerald-200" : "bg-rose-400/10 text-rose-200"
      )}
    >
      <span className="w-6 shrink-0 text-right text-fg/30">{number ?? ""}</span>
      <span className="w-3 shrink-0">{sign}</span>
      <span className="whitespace-pre">{text || " "}</span>
    </div>
  );
}

export default function CodeEditPreview({ edits, baseCode }: CodeEditPreviewProps) {
  const { t } = useI18n();
  const rangeLabel = (start: number, end: number) =>
    start === end ? t("edit.line", { n: start }) : t("edit.lines", { a: start, b: end });
  const lines = baseCode.split("\n");

  return (
    <div className="space-y-3">
      {edits.map((edit, index) => {
        const tag = tags[edit.action];
        const removed =
          edit.action === "add" ? [] : lines.slice(edit.startLine - 1, edit.endLine);
        const added = edit.action === "delete" ? [] : editLines(edit.text);
        const title =
          edit.action === "add"
            ? edit.afterLine === 0
              ? t("edit.start")
              : t("edit.after", { n: edit.afterLine })
            : rangeLabel(edit.startLine, edit.endLine);

        return (
          <div key={index} className="overflow-hidden rounded-xl border border-fg/10">
            <div className="flex items-center gap-2 border-b border-fg/10 px-3 py-2 text-xs">
              <span className={cn("rounded-full px-2 py-0.5", tag.className)}>{t(tag.label)}</span>
              <span className="text-fg/60">{title}</span>
            </div>
            <div className="overflow-x-auto bg-base/40 font-mono text-[11px] leading-5">
              {removed.map((line, i) => {
                const start = edit.action === "add" ? 0 : edit.startLine;
                return <Row key={`r${i}`} sign="-" number={start + i} text={line} />;
              })}
              {added.map((line, i) => (
                <Row key={`a${i}`} sign="+" text={line} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

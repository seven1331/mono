"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, Link2, Loader2, Trash2, UserMinus } from "lucide-react";
import { useI18n } from "@/components/I18nProvider";
import { useToast } from "@/components/Toast";
import type { Key } from "@/lib/i18n/dict";

interface Person {
  id: string;
  name: string;
  email: string;
  image: string | null;
}
interface Snapshot {
  owner: Person;
  members: { role: "EDITOR" | "VIEWER"; user: Person }[];
  invites: { id: string; token: string; role: "EDITOR" | "VIEWER"; expiresAt: string }[];
  access: "owner" | "editor" | "viewer";
}

const ROLE_KEY: Record<string, Key> = { EDITOR: "share.editor", VIEWER: "share.viewer" };

export function Avatar({ name, image, size = 32 }: { name: string; image?: string | null; size?: number }) {
  const hue = Array.from(name).reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 360;
  return image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={image} alt={name} width={size} height={size} className="rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      title={name}
      className="flex shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
      style={{ width: size, height: size, background: `hsl(${hue} 60% 45%)` }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export default function SharePanel({ projectId }: { projectId: string }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [data, setData] = useState<Snapshot | null>(null);
  const [role, setRole] = useState<"EDITOR" | "VIEWER">("EDITOR");
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/share`);
    if (res.ok) setData((await res.json()) as Snapshot);
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    const res = await fetch(`/api/projects/${projectId}/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    setBusy(false);
    if (!res.ok) {
      toast(t(res.status === 429 ? "share.limit" : "err.generic"), "error");
      return;
    }
    const next = (await res.json()) as Snapshot;
    if (next.owner) setData(next);
  };

  const copy = async (token: string) => {
    const url = `${window.location.origin}/invite/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(token);
      toast(t("share.copied"), "success");
      window.setTimeout(() => setCopied(""), 1800);
    } catch {
      window.prompt(t("share.copyManual"), url);
    }
  };

  if (!data) return <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12 rounded-xl" />)}</div>;
  const isOwner = data.access === "owner";

  return (
    <div className="space-y-6">
      <section>
        <h3 className="mb-3 text-xs uppercase tracking-widest text-fg/40">{t("share.people")}</h3>
        <ul className="space-y-2">
          <li className="flex items-center gap-3 rounded-xl border border-fg/10 bg-fg/[.03] p-3">
            <Avatar name={data.owner.name} image={data.owner.image} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{data.owner.name}</p>
              <p className="truncate text-xs text-fg/45">{data.owner.email}</p>
            </div>
            <span className="rounded-full bg-violet-500/15 px-2.5 py-1 text-xs text-violet-200">{t("share.owner")}</span>
          </li>
          <AnimatePresence initial={false}>
            {data.members.map((m) => (
              <motion.li key={m.user.id} layout initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20, height: 0 }} className="flex items-center gap-3 rounded-xl border border-fg/10 bg-fg/[.03] p-3">
                <Avatar name={m.user.name} image={m.user.image} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{m.user.name}</p>
                  <p className="truncate text-xs text-fg/45">{m.user.email}</p>
                </div>
                {isOwner ? (
                  <>
                    <select
                      value={m.role}
                      disabled={busy}
                      onChange={(e) => void act({ action: "role", userId: m.user.id, role: e.target.value })}
                      className="rounded-lg border border-fg/15 bg-transparent px-2 py-1 text-xs"
                    >
                      <option value="EDITOR">{t("share.editor")}</option>
                      <option value="VIEWER">{t("share.viewer")}</option>
                    </select>
                    <button onClick={() => void act({ action: "remove", userId: m.user.id })} aria-label={t("share.remove")} title={t("share.remove")} className="rounded-lg p-1.5 text-fg/50 transition hover:bg-rose-500/15 hover:text-rose-300">
                      <UserMinus size={15} />
                    </button>
                  </>
                ) : (
                  <span className="rounded-full bg-fg/10 px-2.5 py-1 text-xs text-fg/70">{t(ROLE_KEY[m.role])}</span>
                )}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {data.members.length === 0 && <p className="mt-3 text-sm text-fg/45">{t("share.nobody")}</p>}
      </section>

      {isOwner && (
        <section>
          <h3 className="mb-3 text-xs uppercase tracking-widest text-fg/40">{t("share.invite")}</h3>
          <div className="flex flex-wrap items-center gap-2">
            <select value={role} onChange={(e) => setRole(e.target.value as "EDITOR" | "VIEWER")} className="rounded-xl border border-fg/15 bg-transparent px-3 py-2 text-sm">
              <option value="EDITOR">{t("share.editor")}</option>
              <option value="VIEWER">{t("share.viewer")}</option>
            </select>
            <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="rounded-xl border border-fg/15 bg-transparent px-3 py-2 text-sm">
              {[1, 7, 30].map((d) => (
                <option key={d} value={d}>{t("share.days", { n: d })}</option>
              ))}
            </select>
            <motion.button whileTap={{ scale: 0.95 }} disabled={busy} onClick={() => void act({ action: "invite", role, days })} className="flex items-center gap-2 rounded-xl bg-fg px-4 py-2 text-sm font-semibold text-base disabled:opacity-60">
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Link2 size={15} />} {t("share.create")}
            </motion.button>
          </div>

          <ul className="mt-4 space-y-2">
            <AnimatePresence initial={false}>
              {data.invites.map((invite) => (
                <motion.li key={invite.id} layout initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} className="flex items-center gap-2 rounded-xl border border-fg/10 bg-fg/[.03] p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-xs text-fg/70">/invite/{invite.token}</p>
                    <p className="mt-0.5 text-xs text-fg/40">
                      {t(ROLE_KEY[invite.role])} · {t("share.until", { date: new Date(invite.expiresAt).toLocaleDateString(locale) })}
                    </p>
                  </div>
                  <button onClick={() => void copy(invite.token)} className="rounded-lg border border-fg/15 p-2 transition hover:bg-fg/10" aria-label={t("share.copy")} title={t("share.copy")}>
                    {copied === invite.token ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                  </button>
                  <button onClick={() => void act({ action: "revoke", inviteId: invite.id })} className="rounded-lg p-2 text-fg/50 transition hover:bg-rose-500/15 hover:text-rose-300" aria-label={t("share.revoke")} title={t("share.revoke")}>
                    <Trash2 size={14} />
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </section>
      )}

      {!isOwner && (
        <button onClick={async () => { const me = await fetch("/api/auth/session").then((r) => r.json()); await act({ action: "remove", userId: me?.user?.id }); window.location.href = "/dashboard"; }} className="text-sm text-rose-300 hover:underline">
          {t("share.leave")}
        </button>
      )}
    </div>
  );
}

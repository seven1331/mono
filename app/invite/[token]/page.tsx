"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { motion } from "framer-motion";
import { Loader2, UserPlus } from "lucide-react";
import Logo from "@/components/Logo";
import PrefsBar from "@/components/PrefsBar";
import { Aurora } from "@/components/fx";
import { useI18n } from "@/components/I18nProvider";

interface Info {
  project: string;
  owner: string;
  role: "EDITOR" | "VIEWER";
}

export default function InvitePage({ params }: { params: { token: string } }) {
  const { t } = useI18n();
  const router = useRouter();
  const { status } = useSession();
  const [info, setInfo] = useState<Info | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "invalid">("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/invites/${params.token}`)
      .then(async (res) => {
        if (!res.ok) return setState("invalid");
        setInfo((await res.json()) as Info);
        setState("ready");
      })
      .catch(() => setState("invalid"));
  }, [params.token]);

  const accept = async () => {
    setBusy(true);
    const res = await fetch(`/api/invites/${params.token}`, { method: "POST" });
    if (!res.ok) {
      setState("invalid");
      return setBusy(false);
    }
    const { projectId } = (await res.json()) as { projectId: string };
    router.push(`/project/${projectId}`);
  };

  const next = encodeURIComponent(`/invite/${params.token}`);

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden">
      <Aurora />
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <Logo className="text-xl" />
        <PrefsBar />
      </header>
      <div className="flex flex-1 items-center justify-center px-4 pb-16">
        <motion.div initial={{ opacity: 0, y: 30, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="w-full max-w-md rounded-3xl border border-fg/10 bg-raised/80 p-8 text-center shadow-2xl backdrop-blur-xl">
          {state === "loading" && <Loader2 className="mx-auto animate-spin" />}
          {state === "invalid" && (
            <>
              <h1 className="font-display text-xl font-bold">{t("invite.invalid")}</h1>
              <p className="mt-2 text-sm text-fg/55">{t("invite.invalidText")}</p>
              <Link href="/dashboard" className="mt-6 inline-block rounded-full bg-fg px-6 py-2.5 text-sm font-semibold text-base">{t("nav.dashboard")}</Link>
            </>
          )}
          {state === "ready" && info && (
            <>
              <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", delay: 0.15 }} className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/40 to-cyan-400/30">
                <UserPlus />
              </motion.div>
              <h1 className="font-display text-xl font-bold">{t("invite.title", { project: info.project })}</h1>
              <p className="mt-2 text-sm text-fg/55">{t("invite.text", { owner: info.owner, role: t(info.role === "EDITOR" ? "share.editor" : "share.viewer") })}</p>
              {status === "authenticated" ? (
                <motion.button whileTap={{ scale: 0.96 }} disabled={busy} onClick={accept} className="mt-7 w-full rounded-xl bg-fg py-3 text-sm font-semibold text-base disabled:opacity-60">
                  {t("invite.accept")}
                </motion.button>
              ) : (
                <div className="mt-7 grid gap-2">
                  <Link href={`/login?callbackUrl=${next}`} className="rounded-xl bg-fg py-3 text-sm font-semibold text-base">{t("auth.login")}</Link>
                  <Link href={`/login?mode=register&callbackUrl=${next}`} className="rounded-xl border border-fg/20 py-3 text-sm font-semibold">{t("auth.register")}</Link>
                </div>
              )}
            </>
          )}
        </motion.div>
      </div>
    </main>
  );
}

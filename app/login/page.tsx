"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getProviders, signIn } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import { Eye, EyeOff, Github, Loader2 } from "lucide-react";
import Logo from "@/components/Logo";
import PrefsBar from "@/components/PrefsBar";
import { Aurora } from "@/components/fx";
import { useI18n } from "@/components/I18nProvider";
import type { Key } from "@/lib/i18n/dict";

type Mode = "login" | "register";

const safeRedirect = (value: string | null) => (value && value.startsWith("/") && !value.startsWith("//") ? value : "/dashboard");

function strength(password: string) {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[a-zа-я]/.test(password) && /[A-ZА-Я]/.test(password)) score++;
  if (/\d/.test(password) && /[^\w\s]/.test(password)) score++;
  return Math.min(score, 4);
}

const STRENGTH: { label: Key; color: string }[] = [
  { label: "auth.s0", color: "bg-rose-500" },
  { label: "auth.s1", color: "bg-rose-500" },
  { label: "auth.s2", color: "bg-amber-400" },
  { label: "auth.s3", color: "bg-emerald-400" },
  { label: "auth.s4", color: "bg-emerald-400" }
];

function AuthForm() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const redirect = safeRedirect(params.get("callbackUrl"));

  const [mode, setMode] = useState<Mode>(params.get("mode") === "register" ? "register" : "login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<Key | "">("");
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  const [github, setGithub] = useState(false);

  useEffect(() => {
    getProviders().then((list) => setGithub(Boolean(list?.github)));
  }, []);

  const level = useMemo(() => strength(password), [password]);

  const fail = (key: Key) => {
    setError(key);
    setShake((n) => n + 1);
    setBusy(false);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);

    if (mode === "register") {
      if (name.trim().length < 2) return fail("auth.errName");
      if (password.length < 8) return fail("auth.errPassword");
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password })
      }).catch(() => null);
      if (!res) return fail("err.network");
      if (res.status === 409) return fail("auth.errTaken");
      if (res.status === 429) return fail("err.rate");
      if (!res.ok) return fail("auth.errEmail");
    }

    const result = await signIn("credentials", { email, password, redirect: false });
    if (!result || result.error) return fail(result?.error === "RATE_LIMIT" ? "err.rate" : "auth.errCredentials");
    router.push(redirect);
    router.refresh();
  };

  const field = "w-full rounded-xl border border-fg/15 bg-fg/5 px-4 py-3 text-sm text-fg transition placeholder:text-fg/35 focus:border-violet-400/70 focus:bg-fg/[.08]";

  return (
    <motion.div
      initial={{ opacity: 0, y: 30, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 220, damping: 24 }}
      className="w-full max-w-md rounded-3xl border border-fg/10 bg-raised/80 p-8 shadow-2xl backdrop-blur-xl"
    >
      <div className="relative mb-7 grid grid-cols-2 rounded-full border border-fg/10 bg-fg/5 p-1">
        {(["login", "register"] as Mode[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setError("");
            }}
            className={`relative z-10 rounded-full py-2 text-sm font-semibold transition ${mode === m ? "text-base" : "text-fg/60 hover:text-fg"}`}
          >
            {mode === m && <motion.span layoutId="auth-tab" className="absolute inset-0 -z-10 rounded-full bg-fg" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
            {t(m === "login" ? "auth.login" : "auth.register")}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.h1 key={mode} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} transition={{ duration: 0.18 }} className="font-display text-2xl font-bold">
          {t(mode === "login" ? "auth.welcome" : "auth.create")}
        </motion.h1>
      </AnimatePresence>
      <p className="mt-1 text-sm text-fg/50">{t(mode === "login" ? "auth.welcomeSub" : "auth.createSub")}</p>

      {github && (
        <>
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => signIn("github", { callbackUrl: redirect })}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-fg/20 py-3 text-sm font-semibold transition hover:bg-fg/10"
          >
            <Github size={17} /> {t("auth.github")}
          </motion.button>
          <div className="my-5 flex items-center gap-3 text-xs text-fg/35">
            <span className="h-px flex-1 bg-fg/10" /> {t("auth.or")} <span className="h-px flex-1 bg-fg/10" />
          </div>
        </>
      )}

      <form onSubmit={submit} key={shake} className={`${github ? "" : "mt-6"} space-y-3 ${error ? "animate-shake" : ""}`} noValidate>
        <AnimatePresence initial={false}>
          {mode === "register" && (
            <motion.div key="name" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("auth.name")} autoComplete="name" maxLength={50} className={field} />
            </motion.div>
          )}
        </AnimatePresence>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" autoComplete="email" required className={field} />
        <div className="relative">
          <input
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t("auth.password")}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            maxLength={72}
            required
            className={`${field} pr-11`}
          />
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={t("auth.togglePassword")} className="absolute right-3 top-1/2 -translate-y-1/2 text-fg/45 transition hover:text-fg">
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>

        <AnimatePresence initial={false}>
          {mode === "register" && password && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <div className="flex gap-1.5 pt-1">
                {[1, 2, 3, 4].map((n) => (
                  <motion.span key={n} className={`h-1.5 flex-1 rounded-full ${n <= level ? STRENGTH[level].color : "bg-fg/10"}`} layout />
                ))}
              </div>
              <p className="mt-1.5 text-xs text-fg/45">{t(STRENGTH[level].label)}</p>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {error && (
            <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
              {t(error)}
            </motion.p>
          )}
        </AnimatePresence>

        <motion.button
          type="submit"
          disabled={busy}
          whileHover={{ scale: busy ? 1 : 1.02 }}
          whileTap={{ scale: 0.97 }}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-fg py-3 text-sm font-semibold text-base transition disabled:opacity-60"
        >
          {busy && <Loader2 size={16} className="animate-spin" />}
          {t(mode === "login" ? "auth.submitLogin" : "auth.submitRegister")}
        </motion.button>
      </form>
    </motion.div>
  );
}

export default function LoginPage() {
  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden">
      <Aurora />
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <Logo className="text-xl" />
        <PrefsBar />
      </header>
      <div className="flex flex-1 items-center justify-center px-4 pb-16">
        <Suspense fallback={<div className="skeleton h-96 w-full max-w-md rounded-3xl" />}>
          <AuthForm />
        </Suspense>
      </div>
    </main>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { motion, useScroll, useTransform } from "framer-motion";
import { Code2, GitBranch, KanbanSquare, Sparkles, Terminal as TerminalIcon, Users } from "lucide-react";
import Logo from "@/components/Logo";
import PrefsBar from "@/components/PrefsBar";
import { Aurora, Counter, Magnetic, Reveal, SpotlightCard } from "@/components/fx";
import { useI18n } from "@/components/I18nProvider";
import type { Key } from "@/lib/i18n/dict";

const SNIPPET = [
  "export async function sync(project) {",
  "  const files = await project.files();",
  "  await github.push(files, 'update');",
  "  return board.moveDone('sync');",
  "}"
].join("\n");

function CodeWindow() {
  const { t } = useI18n();
  const [length, setLength] = useState(0);
  const done = length >= SNIPPET.length;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setLength(SNIPPET.length);
      return;
    }
    let cancelled = false;
    let timer: number;
    const tick = () => {
      if (cancelled) return;
      setLength((prev) => {
        if (prev >= SNIPPET.length) {
          timer = window.setTimeout(() => !cancelled && setLength(0), 3500);
          return prev;
        }
        timer = window.setTimeout(tick, 28 + Math.random() * 40);
        return prev + 1;
      });
    };
    timer = window.setTimeout(tick, 700);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [done && length === 0]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="relative mx-auto mt-16 w-full max-w-2xl text-left">
      <div className="absolute -inset-px rounded-3xl bg-gradient-to-r from-violet-500/40 via-cyan-400/40 to-fuchsia-500/40 opacity-60 blur-xl" />
      <div className="relative overflow-hidden rounded-3xl border border-fg/10 bg-raised/90 shadow-2xl backdrop-blur">
        <div className="flex items-center gap-2 border-b border-fg/10 px-4 py-3">
          <span className="h-3 w-3 rounded-full bg-rose-400/80" />
          <span className="h-3 w-3 rounded-full bg-amber-400/80" />
          <span className="h-3 w-3 rounded-full bg-emerald-400/80" />
          <span className="ml-3 text-xs text-fg/40">sync.ts</span>
          <span className="ml-auto flex items-center gap-1 text-xs text-emerald-400">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> 2 online
          </span>
        </div>
        <pre className="min-h-[9.5rem] overflow-x-auto p-5 font-mono text-[13px] leading-6 text-fg/85">
          {SNIPPET.slice(0, length)}
          <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-caret bg-violet-400" />
        </pre>
        <motion.div
          initial={false}
          animate={{ opacity: done ? 1 : 0.35, y: done ? 0 : 6 }}
          className="flex items-center gap-2 border-t border-fg/10 bg-violet-500/10 px-5 py-3 text-xs text-violet-200"
        >
          <Sparkles size={14} /> {t("home.aiHint")}
        </motion.div>
      </div>
    </div>
  );
}

const FEATURES: { icon: typeof Users; title: Key; text: Key }[] = [
  { icon: Users, title: "home.f1.title", text: "home.f1.text" },
  { icon: Sparkles, title: "home.f2.title", text: "home.f2.text" },
  { icon: GitBranch, title: "home.f3.title", text: "home.f3.text" },
  { icon: KanbanSquare, title: "home.f4.title", text: "home.f4.text" },
  { icon: TerminalIcon, title: "home.f5.title", text: "home.f5.text" },
  { icon: Code2, title: "home.f6.title", text: "home.f6.text" }
];

const STATS: { value: number; label: Key; suffix?: string }[] = [
  { value: 3, label: "home.stat1" },
  { value: 40, label: "home.stat2", suffix: "+" },
  { value: 100, label: "home.stat3", suffix: "%" }
];

const TECH = ["Next.js", "TypeScript", "Monaco", "Socket.io", "Prisma", "PostgreSQL", "Gemini", "GitHub", "Tailwind", "Framer Motion"];

export default function HomePage() {
  const { t } = useI18n();
  const { status } = useSession();
  const { scrollY } = useScroll();
  const heroY = useTransform(scrollY, [0, 500], [0, 90]);
  const heroOpacity = useTransform(scrollY, [0, 450], [1, 0.2]);
  const words = t("home.title").split(" ");

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Aurora />

      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Logo className="text-xl" />
        <div className="flex items-center gap-3">
          <PrefsBar />
          <Link
            href={status === "authenticated" ? "/dashboard" : "/login"}
            className="rounded-full bg-fg px-5 py-2 text-sm font-semibold text-base transition hover:opacity-85"
          >
            {status === "authenticated" ? t("nav.dashboard") : t("nav.signIn")}
          </Link>
        </div>
      </header>

      <motion.section style={{ y: heroY, opacity: heroOpacity }} className="mx-auto max-w-4xl px-6 pb-24 pt-16 text-center sm:pt-24">
        <motion.span
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="inline-flex items-center gap-2 rounded-full border border-fg/15 bg-fg/5 px-4 py-1.5 text-xs text-fg/70 backdrop-blur"
        >
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> {t("home.badge")}
        </motion.span>

        <h1 className="mt-8 font-display text-4xl font-bold leading-[1.1] tracking-tight sm:text-6xl">
          {words.map((word, i) => (
            <span key={i} className="inline-block overflow-hidden pb-1 align-bottom">
              <motion.span
                className={`mr-[0.25em] inline-block ${i >= words.length - 2 ? "text-gradient" : ""}`}
                initial={{ y: "110%", rotate: 4 }}
                animate={{ y: 0, rotate: 0 }}
                transition={{ delay: 0.15 + i * 0.07, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              >
                {word}
              </motion.span>
            </span>
          ))}
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7, duration: 0.6 }}
          className="mx-auto mt-6 max-w-2xl text-base text-fg/60 sm:text-lg"
        >
          {t("home.subtitle")}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.9, duration: 0.6 }}
          className="mt-10 flex flex-wrap items-center justify-center gap-4"
        >
          <Magnetic>
            <Link href={status === "authenticated" ? "/dashboard" : "/login?mode=register"} className="inline-block rounded-full bg-fg px-8 py-3.5 text-sm font-semibold text-base shadow-[0_0_40px_-8px_rgb(139_92_246/.8)] transition hover:opacity-90">
              {t("home.cta")}
            </Link>
          </Magnetic>
          <Magnetic strength={0.2}>
            <Link href="/marketplace" className="inline-block rounded-full border border-fg/20 px-8 py-3.5 text-sm font-semibold text-fg/80 transition hover:border-fg/50 hover:text-fg">
              {t("home.market")}
            </Link>
          </Magnetic>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1, duration: 0.8 }}>
          <CodeWindow />
        </motion.div>
      </motion.section>

      <section className="border-y border-fg/10 bg-fg/[.02] py-4">
        <div className="flex overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_15%,#000_85%,transparent)]">
          <div className="flex shrink-0 animate-marquee gap-12 pr-12 text-sm font-medium uppercase tracking-widest text-fg/35">
            {[...TECH, ...TECH].map((name, i) => (
              <span key={i}>{name}</span>
            ))}
          </div>
          <div aria-hidden className="flex shrink-0 animate-marquee gap-12 pr-12 text-sm font-medium uppercase tracking-widest text-fg/35">
            {[...TECH, ...TECH].map((name, i) => (
              <span key={i}>{name}</span>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-28">
        <Reveal className="mb-14 text-center">
          <h2 className="font-display text-3xl font-bold sm:text-4xl">{t("home.featuresTitle")}</h2>
        </Reveal>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }, i) => (
            <Reveal key={title} delay={(i % 3) * 0.08}>
              <SpotlightCard whileHover={{ y: -6 }} transition={{ type: "spring", stiffness: 300, damping: 20 }} className="h-full p-7">
                <motion.div whileHover={{ rotate: [0, -10, 10, 0] }} className="mb-5 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/30 to-cyan-400/20 text-violet-300">
                  <Icon size={20} />
                </motion.div>
                <h3 className="text-lg font-semibold">{t(title)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-fg/55">{t(text)}</p>
              </SpotlightCard>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-6 pb-28">
        <div className="grid gap-6 rounded-3xl border border-fg/10 bg-fg/[.03] p-10 text-center sm:grid-cols-3">
          {STATS.map((stat) => (
            <Reveal key={stat.label}>
              <p className="font-display text-5xl font-bold text-gradient">
                <Counter value={stat.value} />
                {stat.suffix}
              </p>
              <p className="mt-2 text-sm text-fg/50">{t(stat.label)}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-6 pb-32 text-center">
        <Reveal>
          <h2 className="font-display text-3xl font-bold sm:text-4xl">{t("home.finalTitle")}</h2>
          <p className="mx-auto mt-4 max-w-xl text-fg/55">{t("home.finalText")}</p>
          <div className="mt-8">
            <Magnetic>
              <Link href="/login?mode=register" className="inline-block rounded-full bg-fg px-10 py-4 text-sm font-semibold text-base transition hover:opacity-90">
                {t("home.cta")}
              </Link>
            </Magnetic>
          </div>
        </Reveal>
      </section>

      <footer className="border-t border-fg/10 py-8 text-center text-xs text-fg/40">
        © {new Date().getFullYear()} mono · {t("home.footer")} · <kbd className="rounded border border-fg/20 px-1.5">Ctrl</kbd> + <kbd className="rounded border border-fg/20 px-1.5">K</kbd>
      </footer>
    </main>
  );
}

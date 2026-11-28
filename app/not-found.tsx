"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Aurora } from "@/components/fx";
import { useI18n } from "@/components/I18nProvider";

export default function NotFound() {
  const { t } = useI18n();
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6 text-center">
      <Aurora />
      <motion.p initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 160, damping: 14 }} className="font-display text-8xl font-bold text-gradient sm:text-9xl">
        404
      </motion.p>
      <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="mt-4 text-fg/60">{t("notFound.text")}</motion.p>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.45 }}>
        <Link href="/" className="mt-8 inline-block rounded-full bg-fg px-7 py-3 text-sm font-semibold text-base">{t("notFound.home")}</Link>
      </motion.div>
    </main>
  );
}

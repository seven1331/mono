"use client";

import { SessionProvider } from "next-auth/react";
import { MotionConfig } from "framer-motion";
import { I18nProvider } from "@/components/I18nProvider";
import { ThemeProvider, type Theme } from "@/components/ThemeProvider";
import { ToastProvider } from "@/components/Toast";
import CommandPalette from "@/components/CommandPalette";
import type { Lang } from "@/lib/i18n/dict";

export default function Providers({
  children,
  lang,
  theme
}: {
  children: React.ReactNode;
  lang: Lang;
  theme: Theme;
}) {
  return (
    <SessionProvider>
      <I18nProvider initial={lang}>
        <ThemeProvider initial={theme}>
          <MotionConfig reducedMotion="user">
            <ToastProvider>
              {children}
              <CommandPalette />
            </ToastProvider>
          </MotionConfig>
        </ThemeProvider>
      </I18nProvider>
    </SessionProvider>
  );
}

import type { Metadata, Viewport } from "next";
import { Inter, Unbounded } from "next/font/google";
import { cookies, headers } from "next/headers";
import "./globals.css";
import Providers from "@/components/Providers";
import { themeScript, type Theme } from "@/components/ThemeProvider";
import { detectLang } from "@/lib/i18n/dict";

const inter = Inter({ subsets: ["latin", "cyrillic"], variable: "--font-inter", display: "swap" });
const unbounded = Unbounded({ subsets: ["latin", "cyrillic"], variable: "--font-unbounded", display: "swap" });

export const metadata: Metadata = {
  title: { default: "mono", template: "%s · mono" },
  description: "mono — collaborative code workspace with an AI assistant, board and GitHub sync"
};

export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#08090d" }, { media: "(prefers-color-scheme: light)", color: "#f8f8fb" }] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const store = cookies();
  const lang = detectLang(store.get("mono-lang")?.value, headers().get("accept-language"));
  const raw = store.get("mono-theme")?.value;
  const theme: Theme = raw === "light" || raw === "dark" ? raw : "system";

  return (
    <html lang={lang} className={`${inter.variable} ${unbounded.variable}${theme === "light" ? " light" : ""}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="bg-base font-sans text-fg">
        <Providers lang={lang} theme={theme}>
          {children}
        </Providers>
      </body>
    </html>
  );
}

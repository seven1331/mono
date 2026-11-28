"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, ClipboardList, ExternalLink, Loader2, Plus, ShieldCheck, ShoppingBag, Trash2 } from "lucide-react";
import Logo from "@/components/Logo";
import PrefsBar from "@/components/PrefsBar";
import { Aurora, SpotlightCard } from "@/components/fx";
import { useI18n } from "@/components/I18nProvider";
import { useToast } from "@/components/Toast";
import { cn } from "@/lib/utils";
import type { Key } from "@/lib/i18n/dict";

interface Product {
  id: string;
  title: string;
  price: number;
  description: string;
  status: "APPROVED" | "PENDING";
  ownerId: string | null;
  createdAt: string;
}
interface Purchase {
  id: string;
  title: string;
  date: string;
}

type Tab = "catalog" | "mine" | "sell";

export default function MarketplacePage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const { status, data: session } = useSession();
  const [products, setProducts] = useState<Product[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("catalog");
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/products").catch(() => null);
    if (res?.ok) {
      const data = (await res.json()) as { products: Product[]; isAdmin: boolean; userId: string | null };
      setProducts(data.products);
      setIsAdmin(data.isAdmin);
      setUserId(data.userId);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    try {
      setPurchases(JSON.parse(localStorage.getItem("mono-purchases") || "[]") as Purchase[]);
    } catch {
      /* пусто */
    }
  }, [load, status]);

  const money = (value: number) => `${value.toLocaleString(locale)} ₽`;
  const catalog = products.filter((p) => p.status === "APPROVED");
  const mine = products.filter((p) => p.ownerId === userId && userId);
  const pending = products.filter((p) => p.status === "PENDING");

  const buy = (product: Product) => {
    const next = [{ id: `${product.id}-${Date.now()}`, title: product.title, date: new Date().toLocaleDateString(locale) }, ...purchases].slice(0, 50);
    setPurchases(next);
    try {
      localStorage.setItem("mono-purchases", JSON.stringify(next));
    } catch {
      /* ignore */
    }
    window.open(`https://www.google.com/search?tbm=shop&q=${encodeURIComponent(product.title)}`, "_blank", "noopener,noreferrer");
    toast(t("market.notice"), "info");
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const res = await fetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, price: Number(price), description })
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return toast(t(res?.status === 429 ? "err.rate" : "err.generic"), "error");
    setTitle("");
    setPrice("");
    setDescription("");
    toast(t("market.submitted"), "success");
    await load();
    setTab("mine");
  };

  const moderate = async (id: string, action: "approve" | "delete") => {
    const res = await fetch(`/api/products/${id}`, { method: action === "approve" ? "PATCH" : "DELETE" }).catch(() => null);
    if (!res?.ok) return toast(t("err.generic"), "error");
    await load();
  };

  const tabs: { id: Tab; label: Key; icon: typeof ShoppingBag }[] = [
    { id: "catalog", label: "market.catalog", icon: ShoppingBag },
    { id: "mine", label: "market.mine", icon: ClipboardList },
    { id: "sell", label: "market.sell", icon: Plus }
  ];
  const field = "w-full rounded-xl border border-fg/10 bg-fg/5 px-4 py-3 text-sm placeholder:text-fg/40 focus:border-violet-400/60";

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Aurora />
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Link href={status === "authenticated" ? "/dashboard" : "/"} className="flex items-center gap-2 text-sm text-fg/65 transition hover:text-fg">
          <ArrowLeft className="h-4 w-4" />
          {t("common.back")}
        </Link>
        <div className="flex items-center gap-3">
          <PrefsBar />
          <Logo className="text-2xl" />
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8 rounded-3xl border border-fg/10 bg-gradient-to-br from-violet-500/15 via-fg/[0.03] to-cyan-500/10 p-7 sm:p-10">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[.24em] text-violet-300">MONO / COMMUNITY</p>
          <h1 className="font-display text-3xl font-bold sm:text-4xl">{t("market.title")}</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-fg/60">{t("market.subtitle")}</p>
        </motion.div>

        <div className="mb-7 flex flex-wrap gap-1 border-b border-fg/10">
          {tabs.map((item) => (
            <button key={item.id} onClick={() => setTab(item.id)} className={cn("relative flex items-center gap-2 px-4 py-3 text-sm transition", tab === item.id ? "text-fg" : "text-fg/55 hover:text-fg")}>
              <item.icon className="h-4 w-4" />
              {t(item.label)}
              {tab === item.id && <motion.span layoutId="market-tab" className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-gradient-to-r from-violet-400 to-cyan-400" />}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            {tab === "catalog" &&
              (loading ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-56 rounded-2xl" />)}</div>
              ) : catalog.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-fg/15 py-20 text-center text-fg/50">{t("market.empty")}</div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {catalog.map((product, index) => (
                    <motion.div key={product.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index, 9) * 0.05 }}>
                      <SpotlightCard whileHover={{ y: -4 }} className="h-full">
                        <article className="flex h-full flex-col p-6">
                          <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-violet-400/10 text-violet-400"><ShoppingBag className="h-5 w-5" /></div>
                          <h2 className="font-display font-semibold">{product.title}</h2>
                          <p className="mt-2 flex-1 text-sm leading-6 text-fg/55">{product.description}</p>
                          <div className="mt-6 flex items-center justify-between gap-3">
                            <span className="font-display text-lg font-bold">{money(product.price)}</span>
                            <motion.button whileTap={{ scale: 0.94 }} onClick={() => buy(product)} className="flex items-center gap-2 rounded-xl bg-fg px-4 py-2.5 text-sm font-semibold text-base">
                              {t("market.find")} <ExternalLink className="h-3.5 w-3.5" />
                            </motion.button>
                          </div>
                          {isAdmin && <button onClick={() => void moderate(product.id, "delete")} className="mt-3 self-start text-xs text-rose-300 hover:underline">{t("market.remove")}</button>}
                        </article>
                      </SpotlightCard>
                    </motion.div>
                  ))}
                </div>
              ))}

            {tab === "mine" && (
              <div className="grid gap-6 md:grid-cols-2">
                <div className="rounded-2xl border border-fg/10 bg-fg/[.03] p-5">
                  <h2 className="mb-4 font-display font-semibold">{t("market.history")}</h2>
                  {purchases.length === 0 ? (
                    <p className="text-sm text-fg/50">{t("market.historyEmpty")}</p>
                  ) : (
                    <div className="space-y-3">
                      {purchases.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-fg/10 p-3">
                          <p className="text-sm font-medium">{item.title}</p>
                          <span className="text-xs text-fg/40">{item.date}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="mt-4 text-xs leading-5 text-fg/35">{t("market.noPayments")}</p>
                </div>

                <div className="space-y-6">
                  <div className="rounded-2xl border border-fg/10 bg-fg/[.03] p-5">
                    <h2 className="mb-4 font-display font-semibold">{t("market.requests")}</h2>
                    {status !== "authenticated" ? (
                      <Link href="/login?callbackUrl=/marketplace" className="text-sm text-violet-400 hover:underline">{t("market.loginNeeded")}</Link>
                    ) : mine.length === 0 ? (
                      <p className="text-sm text-fg/50">{t("market.requestsEmpty")}</p>
                    ) : (
                      <div className="space-y-3">
                        {mine.map((item) => (
                          <div key={item.id} className="rounded-xl border border-fg/10 p-3">
                            <div className="flex justify-between gap-3">
                              <p className="text-sm font-medium">{item.title}</p>
                              <span className={cn("h-fit rounded-full px-2.5 py-1 text-xs", item.status === "APPROVED" ? "bg-emerald-400/10 text-emerald-200" : "bg-amber-400/10 text-amber-200")}>
                                {t(item.status === "APPROVED" ? "market.approved" : "market.pending")}
                              </span>
                            </div>
                            <p className="mt-2 text-xs text-fg/45">{money(item.price)} · {new Date(item.createdAt).toLocaleDateString(locale)}</p>
                            <button onClick={() => void moderate(item.id, "delete")} className="mt-2 text-xs text-fg/40 hover:text-rose-300"><Trash2 className="mr-1 inline h-3 w-3" />{t("market.remove")}</button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {isAdmin && (
                    <div className="rounded-2xl border border-violet-400/30 bg-violet-500/5 p-5">
                      <h2 className="mb-4 flex items-center gap-2 font-display font-semibold"><ShieldCheck className="h-4 w-4" />{t("market.moderation")}</h2>
                      {pending.length === 0 ? <p className="text-sm text-fg/50">{t("market.moderationEmpty")}</p> : pending.map((item) => (
                        <div key={item.id} className="mb-3 rounded-xl border border-fg/10 p-3">
                          <p className="text-sm font-medium">{item.title} · {money(item.price)}</p>
                          <p className="mt-1 text-xs text-fg/55">{item.description}</p>
                          <div className="mt-3 flex gap-2">
                            <button onClick={() => void moderate(item.id, "approve")} className="rounded-lg bg-fg px-3 py-1.5 text-xs font-semibold text-base"><Check className="mr-1 inline h-3 w-3" />{t("market.approve")}</button>
                            <button onClick={() => void moderate(item.id, "delete")} className="rounded-lg border border-fg/20 px-3 py-1.5 text-xs">{t("market.reject")}</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === "sell" && (
              <div className="max-w-2xl rounded-2xl border border-fg/10 bg-fg/[.03] p-6 sm:p-8">
                <h2 className="font-display text-xl font-semibold">{t("market.sellTitle")}</h2>
                <p className="mt-2 text-sm leading-6 text-fg/50">{t("market.sellText")}</p>
                {status === "authenticated" || session ? (
                  <form onSubmit={submit} className="mt-6 space-y-4">
                    <input required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("market.fTitle")} className={field} />
                    <input required type="number" min="0" max="10000000" step="1" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={t("market.fPrice")} className={field} />
                    <textarea required rows={4} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t("market.fDesc")} className={cn(field, "resize-y")} />
                    <motion.button whileTap={{ scale: 0.97 }} disabled={busy} type="submit" className="flex items-center gap-2 rounded-xl bg-fg px-5 py-3 text-sm font-semibold text-base disabled:opacity-60">
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                      {t("market.submit")}
                    </motion.button>
                  </form>
                ) : (
                  <Link href="/login?callbackUrl=/marketplace" className="mt-6 inline-block rounded-xl bg-fg px-5 py-3 text-sm font-semibold text-base">{t("auth.login")}</Link>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </section>
    </main>
  );
}

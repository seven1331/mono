"use client";

import { useEffect, useRef } from "react";
import { animate, motion, useInView, useMotionValue, useSpring, type HTMLMotionProps } from "framer-motion";

/** Фон-аврора: три плавающих размытых пятна + сетка */
export function Aurora({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 -z-10 overflow-hidden ${className}`}>
      <div className="absolute -left-[10%] -top-[20%] h-[55vw] max-h-[620px] w-[55vw] max-w-[620px] animate-float1 rounded-full bg-violet-500/25 blur-[110px]" />
      <div className="absolute -right-[8%] top-[5%] h-[45vw] max-h-[520px] w-[45vw] max-w-[520px] animate-float2 rounded-full bg-cyan-400/20 blur-[110px]" />
      <div className="absolute bottom-[-25%] left-[25%] h-[50vw] max-h-[560px] w-[50vw] max-w-[560px] animate-float3 rounded-full bg-fuchsia-500/15 blur-[120px]" />
      <div className="bg-grid absolute inset-0" />
    </div>
  );
}

/** Карточка с подсветкой, следящей за курсором */
export function SpotlightCard({ className = "", children, ...rest }: HTMLMotionProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  const onMove = (event: React.MouseEvent<HTMLDivElement>) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    ref.current?.style.setProperty("--x", `${event.clientX - box.left}px`);
    ref.current?.style.setProperty("--y", `${event.clientY - box.top}px`);
  };
  return (
    <motion.div
      ref={ref}
      onMouseMove={onMove}
      className={`group relative overflow-hidden rounded-2xl border border-fg/10 bg-fg/[.03] ${className}`}
      {...rest}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background: "radial-gradient(260px circle at var(--x,50%) var(--y,50%), rgb(139 92 246 / .16), transparent 70%)" }}
      />
      <div className="relative">{children as React.ReactNode}</div>
    </motion.div>
  );
}

/** Кнопка/ссылка, слегка «притягивающаяся» к курсору */
export function Magnetic({ children, strength = 0.3 }: { children: React.ReactNode; strength?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useSpring(useMotionValue(0), { stiffness: 220, damping: 16 });
  const y = useSpring(useMotionValue(0), { stiffness: 220, damping: 16 });
  return (
    <motion.div
      ref={ref}
      style={{ x, y, display: "inline-block" }}
      onMouseMove={(event) => {
        const box = ref.current?.getBoundingClientRect();
        if (!box) return;
        x.set((event.clientX - (box.left + box.width / 2)) * strength);
        y.set((event.clientY - (box.top + box.height / 2)) * strength);
      }}
      onMouseLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </motion.div>
  );
}

/** Число, плавно «накручивающееся» при появлении */
export function Counter({ value, className = "" }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  useEffect(() => {
    if (!inView || !ref.current) return;
    const node = ref.current;
    const controls = animate(0, value, {
      duration: 1.1,
      ease: "easeOut",
      onUpdate: (v) => {
        node.textContent = String(Math.round(v));
      }
    });
    return () => controls.stop();
  }, [inView, value]);
  return (
    <span ref={ref} className={className}>
      0
    </span>
  );
}

/** Появление при скролле */
export function Reveal({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

export const spring = { type: "spring", stiffness: 380, damping: 30 } as const;

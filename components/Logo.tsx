import Link from "next/link";
import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
}

export default function Logo({ className }: LogoProps) {
  return (
    <Link
      href="/"
      className={cn(
        "font-display text-lg font-bold lowercase tracking-tight text-fg",
        className
      )}
    >
      mono
    </Link>
  );
}

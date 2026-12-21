"use client";

import { usePathname } from "next/navigation";
import { AppShell } from "@/components/app-shell";

const STANDALONE_ROUTES = new Set(["/login", "/register", "/reset-password"]);

export function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname && STANDALONE_ROUTES.has(pathname)) {
    return <>{children}</>;
  }
  return <AppShell>{children}</AppShell>;
}

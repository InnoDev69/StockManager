"use client"

import { useCallback, useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Menu, PanelLeftClose, PanelLeftOpen, TriangleAlert, X } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Sidebar } from "@/components/sidebar"
import { useStockly } from "@/lib/store"
import { MOCK_USER } from "@/lib/types"

const DESKTOP_KEY = "stockly-sidebar-open"
const DESKTOP_QUERY = "(min-width: 1024px)"

function pageTitle(pathname: string): string {
  if (pathname === "/") return "Dashboard"
  if (pathname === "/sales/new") return "Nueva venta"
  if (/^\/sales\/[^/]+\/edit$/.test(pathname)) return "Editar venta"
  if (pathname === "/sales") return "Historial de ventas"
  if (pathname === "/products/new") return "Nuevo producto"
  if (pathname === "/products/barcodes") return "Códigos de barras"
  if (/^\/products\/[^/]+$/.test(pathname)) return "Detalle de producto"
  if (pathname === "/products") return "Inventario"
  if (pathname.startsWith("/customers")) return "Fiados"
  if (pathname === "/inventory/stock_scan") return "Escaneo de stock"
  if (pathname.startsWith("/inventory")) return "Control de stock"
  if (pathname.startsWith("/metrics")) return "Reportes"
  if (pathname.startsWith("/settings")) return "Configuración"
  return "Stockly"
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const { lowStock, state } = useStockly()

  const [isDesktop, setIsDesktop] = useState(false)
  const [desktopOpen, setDesktopOpen] = useState(true)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [prefsLoaded, setPrefsLoaded] = useState(false)

  useEffect(() => {
    const media = window.matchMedia(DESKTOP_QUERY)
    const apply = () => {
      setIsDesktop(media.matches)
      if (media.matches) setMobileOpen(false)
    }
    apply()
    media.addEventListener("change", apply)
    return () => media.removeEventListener("change", apply)
  }, [])

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DESKTOP_KEY)
      if (saved === "0") setDesktopOpen(false)
    } catch {
      // Sin acceso al almacenamiento: se usa el estado por defecto (abierto).
    }
    setPrefsLoaded(true)
  }, [])

  // El drawer móvil nunca persiste su estado y se cierra al navegar.
  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!mobileOpen || isDesktop) return
    const previousOverflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = "hidden"
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false)
    }
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.documentElement.style.overflow = previousOverflow
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [mobileOpen, isDesktop])

  const toggleSidebar = useCallback(() => {
    if (isDesktop) {
      setDesktopOpen((previous) => {
        const next = !previous
        try {
          window.localStorage.setItem(DESKTOP_KEY, next ? "1" : "0")
        } catch {
          // Preferencia solo de sesión si el almacenamiento no está disponible.
        }
        return next
      })
    } else {
      setMobileOpen((previous) => !previous)
    }
  }, [isDesktop])

  const closeMobile = useCallback(() => setMobileOpen(false), [])

  const compact = isDesktop && !desktopOpen
  const title = pageTitle(pathname)
  const alertCount = lowStock.length

  return (
    <div className="min-h-svh bg-background">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Saltar al contenido
      </a>

      <Sidebar compact={compact} mobileOpen={mobileOpen} ready={prefsLoaded} onNavigate={closeMobile} />

      {!isDesktop && mobileOpen ? (
        <button
          type="button"
          aria-label="Cerrar menú"
          onClick={closeMobile}
          className="fixed inset-0 z-40 cursor-default bg-black/60 backdrop-blur-[2px]"
        />
      ) : null}

      <div
        className={cn(
          "flex min-h-svh flex-col",
          prefsLoaded && "transition-[padding-left] duration-200 ease-out",
          desktopOpen ? "lg:pl-64" : "lg:pl-16"
        )}
      >
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2.5 border-b border-border bg-background/85 px-3 backdrop-blur sm:gap-3 sm:px-4 lg:px-6">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={toggleSidebar}
            aria-label={
              isDesktop
                ? desktopOpen
                  ? "Contraer menú lateral"
                  : "Expandir menú lateral"
                : mobileOpen
                  ? "Cerrar menú"
                  : "Abrir menú"
            }
            aria-controls="barra-lateral"
            aria-expanded={isDesktop ? desktopOpen : mobileOpen}
            className="text-muted-foreground hover:text-foreground"
          >
            {isDesktop ? (
              desktopOpen ? (
                <PanelLeftClose aria-hidden />
              ) : (
                <PanelLeftOpen aria-hidden />
              )
            ) : mobileOpen ? (
              <X aria-hidden />
            ) : (
              <Menu aria-hidden />
            )}
          </Button>

          <div className="flex min-w-0 flex-1 items-baseline gap-2">
            <h1 className="truncate text-sm font-semibold tracking-tight text-foreground sm:text-[15px]">
              {title}
            </h1>
            <span className="hidden truncate text-xs text-muted-foreground md:inline">
              {state.settings.businessName}
            </span>
          </div>

          <Link
            href="/inventory"
            aria-label={`${alertCount} productos con stock bajo. Ir a control de stock`}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-2.5",
              alertCount > 0
                ? "border-warning/30 bg-warning-soft text-warning hover:bg-warning/20"
                : "border-border bg-card text-muted-foreground hover:bg-accent"
            )}
          >
            <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
            <span className="tabular-nums">{alertCount}</span>
            <span className="hidden sm:inline">stock bajo</span>
          </Link>

          <div className="flex shrink-0 items-center gap-2 rounded-md border border-border bg-card py-1 pl-1 pr-1 xl:pr-2.5">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/15 text-[11px] font-semibold text-primary ring-1 ring-primary/30">
              {MOCK_USER.initials}
            </span>
            <span className="hidden min-w-0 flex-col leading-tight xl:flex">
              <span className="max-w-36 truncate text-xs font-medium text-foreground">
                {MOCK_USER.name}
              </span>
              <span className="max-w-36 truncate text-[11px] text-muted-foreground">
                {MOCK_USER.role}
              </span>
            </span>
          </div>
        </header>

        <main id="contenido" className="flex-1 px-4 py-5 sm:px-6 lg:px-7 lg:py-6">
          <div className="mx-auto w-full min-w-0 max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  )
}

"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BarChart3,
  BookOpen,
  Boxes,
  LayoutDashboard,
  Package,
  Plus,
  ReceiptText,
  Settings,
  ShoppingCart,
  Store,
  TriangleAlert,
} from "lucide-react"
import { cn } from "cn"
import { useStockly } from "@/lib/store"
import { MOCK_USER } from "@/lib/types"

interface NavEntry {
  href: string
  label: string
  icon: typeof LayoutDashboard
  exact?: boolean
}

const NAV_ENTRIES: NavEntry[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/products", label: "Inventario", icon: Package },
  { href: "/sales", label: "Ventas", icon: ReceiptText },
  { href: "/customers", label: "Fiados", icon: BookOpen },
  { href: "/inventory", label: "Stock", icon: Boxes },
  { href: "/metrics", label: "Reportes", icon: BarChart3 },
  { href: "/settings", label: "Configuración", icon: Settings },
]

function isEntryActive(pathname: string, entry: NavEntry): boolean {
  if (entry.exact) return pathname === entry.href
  return pathname === entry.href || pathname.startsWith(`${entry.href}/`)
}

interface SidebarProps {
  compact: boolean
  mobileOpen: boolean
  ready: boolean
  onNavigate: () => void
}

export function Sidebar({ compact, mobileOpen, ready, onNavigate }: SidebarProps) {
  const pathname = usePathname()
  const { lowStock, state } = useStockly()
  const alertCount = lowStock.length

  return (
    <aside
      id="barra-lateral"
      aria-label="Menú lateral"
      className={cn(
        "fixed inset-y-0 left-0 z-50 flex w-72 max-w-[86vw] flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:translate-x-0 lg:max-w-none",
        ready && "transition-[width,transform] duration-200 ease-out",
        mobileOpen ? "translate-x-0 shadow-2xl shadow-black/50" : "-translate-x-full",
        compact ? "lg:w-16" : "lg:w-64"
      )}
    >
      {/* Marca */}
      <div
        className={cn(
          "flex h-14 shrink-0 items-center gap-2.5 border-b border-sidebar-border",
          compact ? "lg:justify-center lg:px-0" : "px-4"
        )}
      >
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Stockly — ir al dashboard"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground shadow-[0_0_0_1px_rgba(16,185,129,0.35),0_6px_18px_-8px_rgba(16,185,129,0.8)]">
            <Store className="size-4" aria-hidden />
          </span>
          <span className={cn("flex flex-col leading-none", compact && "lg:hidden")}>
            <span className="text-[15px] font-semibold tracking-tight text-foreground">Stockly</span>
            <span className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
              POS &amp; Inventario
            </span>
          </span>
        </Link>
      </div>

      <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
        {/* Navegación principal */}
        <nav aria-label="Navegación principal" className="flex flex-col gap-1">
          <p
            className={cn(
              "mb-1 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/80",
              compact && "lg:hidden"
            )}
          >
            Menú
          </p>
          {NAV_ENTRIES.map((entry) => {
            const active = isEntryActive(pathname, entry)
            const Icon = entry.icon
            return (
              <Link
                key={entry.href}
                href={entry.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                title={compact ? entry.label : undefined}
                className={cn(
                  "relative flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  compact && "lg:justify-center lg:px-0",
                  active
                    ? "bg-brand-soft text-primary before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-primary"
                    : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                <span className={cn("truncate", compact && "lg:sr-only")}>{entry.label}</span>
              </Link>
            )
          })}
        </nav>

        {/* Alerta de stock bajo */}
        <div className="flex flex-col gap-1">
          <p
            className={cn(
              "mb-1 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/80",
              compact && "lg:hidden"
            )}
          >
            Alertas
          </p>
          <Link
            href="/inventory"
            onClick={onNavigate}
            title={compact ? `Stock bajo: ${alertCount} productos` : undefined}
            className={cn(
              "relative flex h-9 items-center gap-3 rounded-md border px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
              compact && "lg:justify-center lg:px-0",
              alertCount > 0
                ? "border-warning/30 bg-warning-soft text-warning hover:bg-warning/20"
                : "border-border bg-panel-2/60 text-muted-foreground hover:bg-sidebar-accent"
            )}
          >
            <TriangleAlert className="size-4 shrink-0" aria-hidden />
            <span className={cn("flex-1 truncate", compact && "lg:sr-only")}>Stock bajo</span>
            <span
              className={cn(
                "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums",
                alertCount > 0
                  ? "bg-warning text-[#1c1303]"
                  : "bg-panel-2 text-muted-foreground",
                compact && "lg:absolute lg:-right-1 lg:-top-1 lg:h-4 lg:min-w-4 lg:px-1 lg:text-[10px]"
              )}
              aria-label={`${alertCount} productos con stock bajo`}
            >
              {alertCount}
            </span>
          </Link>
        </div>

        {/* Acciones rápidas */}
        <div className="flex flex-col gap-2">
          <p
            className={cn(
              "px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/80",
              compact && "lg:hidden"
            )}
          >
            Acciones rápidas
          </p>
          <Link
            href="/sales/new"
            onClick={onNavigate}
            title={compact ? "Nueva venta" : undefined}
            className={cn(
              "flex h-9 items-center gap-2.5 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar",
              compact && "lg:justify-center lg:px-0"
            )}
          >
            <ShoppingCart className="size-4 shrink-0" aria-hidden />
            <span className={cn("truncate", compact && "lg:sr-only")}>Nueva venta</span>
          </Link>
          <Link
            href="/products/new"
            onClick={onNavigate}
            title={compact ? "Nuevo producto" : undefined}
            className={cn(
              "flex h-9 items-center gap-2.5 rounded-md border border-sidebar-border bg-panel-2/50 px-3 text-sm font-medium text-sidebar-foreground transition-colors hover:border-primary/40 hover:bg-sidebar-accent outline-none focus-visible:ring-2 focus-visible:ring-ring",
              compact && "lg:justify-center lg:px-0"
            )}
          >
            <Plus className="size-4 shrink-0" aria-hidden />
            <span className={cn("truncate", compact && "lg:sr-only")}>Nuevo producto</span>
          </Link>
        </div>
      </div>

      {/* Usuario de la demo */}
      <div
        className={cn(
          "shrink-0 border-t border-sidebar-border p-3",
          compact && "lg:flex lg:justify-center lg:px-2"
        )}
      >
        <div
          className="flex items-center gap-2.5 rounded-md"
          title={compact ? `${MOCK_USER.name} · ${MOCK_USER.role}` : undefined}
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary ring-1 ring-primary/30">
            {MOCK_USER.initials}
          </span>
          <span className={cn("flex min-w-0 flex-col", compact && "lg:sr-only")}>
            <span className="truncate text-sm font-medium text-foreground">{MOCK_USER.name}</span>
            <span className="truncate text-xs text-muted-foreground">{MOCK_USER.role}</span>
          </span>
        </div>
        <p
          className={cn(
            "mt-2 truncate px-1 text-[11px] text-muted-foreground/70",
            compact && "lg:hidden"
          )}
        >
          {state.settings.businessName}
        </p>
      </div>
    </aside>
  )
}

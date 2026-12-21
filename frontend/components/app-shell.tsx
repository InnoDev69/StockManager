"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  BellIcon,
  BoxesIcon,
  ChartColumnIcon,
  ChevronDownIcon,
  CircleHelpIcon,
  FileUpIcon,
  HandCoinsIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  MenuIcon,
  PackageIcon,
  PackagePlusIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  ReceiptTextIcon,
  SettingsIcon,
  ShoppingCartIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useProducts, useProfile } from "@/lib/hooks";
import { needsStockAlert } from "@/lib/format";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  exact?: boolean;
  lowStockBadge?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/", icon: LayoutDashboardIcon, exact: true },
  { label: "Inventario", href: "/products", icon: PackageIcon },
  { label: "Ventas", href: "/sales", icon: ReceiptTextIcon },
  { label: "Fiados", href: "/customers", icon: HandCoinsIcon },
  { label: "Stock", href: "/inventory", icon: BoxesIcon, lowStockBadge: true },
  { label: "Importar CSV", href: "/import", icon: FileUpIcon },
  { label: "Reportes", href: "/metrics", icon: ChartColumnIcon },
  { label: "Notificaciones", href: "/notifications", icon: BellIcon },
  { label: "Administración", href: "/users", icon: UsersIcon },
  { label: "Configuración", href: "/settings", icon: SettingsIcon },
  { label: "Ayuda", href: "/help", icon: CircleHelpIcon },
];

const ROUTE_LABELS: Array<{ href: string; label: string }> = [
  { href: "/changelog", label: "Novedades" },
  { href: "/products/export-view", label: "Exportar productos" },
];

function isItemActive(item: NavItem, pathname: string): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function getPageLabel(pathname: string): string {
  const extra = ROUTE_LABELS.find(
    (route) =>
      pathname === route.href || pathname.startsWith(`${route.href}/`),
  );
  if (extra) return extra.label;
  const item = NAV_ITEMS.find((nav) => isItemActive(nav, pathname));
  return item?.label ?? "Dashboard";
}

interface UserMenuProps {
  userName: string;
  userRole: string;
  initials: string;
  variant: "header" | "sidebar" | "collapsed";
  onNavigate?: () => void;
}

function UserMenu({
  userName,
  userRole,
  initials,
  variant,
  onNavigate,
}: UserMenuProps) {
  const triggerClass =
    variant === "sidebar"
      ? "flex w-full min-w-0 items-center gap-2.5 rounded-lg border border-border bg-glass px-2.5 py-2 text-left transition-colors outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring"
      : variant === "collapsed"
        ? "flex size-9 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        : "flex min-w-0 items-center gap-2 rounded-lg border border-border bg-glass py-1 pr-2 pl-1.5 transition-colors outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label={`Menú de usuario: ${userName}, ${userRole}`}
            className={triggerClass}
          />
        }
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-foreground">
          {initials}
        </span>
        {variant === "sidebar" ? (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-foreground">
                {userName}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {userRole}
              </span>
            </span>
            <ChevronDownIcon
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden
            />
          </>
        ) : null}
        {variant === "header" ? (
          <>
            <span className="hidden min-w-0 text-sm font-medium whitespace-nowrap text-foreground sm:block">
              {userName}
            </span>
            <ChevronDownIcon
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden
            />
          </>
        ) : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={variant === "header" ? "end" : "start"}
        side={variant === "header" ? "bottom" : "top"}
        sideOffset={6}
        className="w-64 min-w-64 border border-border bg-popover p-1.5"
      >
        <div className="flex items-center gap-2.5 px-2 py-1.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-foreground">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">
              {userName}
            </p>
            <p className="truncate text-xs text-muted-foreground">{userRole}</p>
          </div>
        </div>
        <DropdownMenuSeparator className="my-1.5" />
        <DropdownMenuItem
          render={<Link href="/changelog" onClick={onNavigate} />}
          className="cursor-pointer gap-2 px-2 py-1.5"
        >
          <SparklesIcon aria-hidden />
          Novedades
        </DropdownMenuItem>
        <DropdownMenuItem
          render={<Link href="/settings" onClick={onNavigate} />}
          className="cursor-pointer gap-2 px-2 py-1.5"
        >
          <SettingsIcon aria-hidden />
          Configuración
        </DropdownMenuItem>
        <DropdownMenuSeparator className="my-1.5" />
        <DropdownMenuItem
          variant="destructive"
          render={<Link href="/login" onClick={onNavigate} />}
          className="cursor-pointer gap-2 px-2 py-1.5"
        >
          <LogOutIcon aria-hidden />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "US";
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

interface SidebarBodyProps {
  collapsed: boolean;
  onNavigate?: () => void;
  lowStockCount: number;
  userName: string;
  userRole: string;
  onToggleCollapse?: () => void;
  showCollapseControl?: boolean;
}

function SidebarBody({
  collapsed,
  onNavigate,
  lowStockCount,
  userName,
  userRole,
  onToggleCollapse,
  showCollapseControl = false,
}: SidebarBodyProps) {
  const pathname = usePathname();
  const initials = getInitials(userName);

  return (
    <div className="flex h-full min-h-0 flex-col bg-deep">
      <div
        className={cn(
          "flex h-14 shrink-0 items-center gap-2 border-b border-border px-3",
          collapsed && "justify-center px-2",
        )}
      >
        <Link
          href="/"
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Stockly — Ir al dashboard"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-base font-bold text-primary-foreground">
            S
          </span>
          {!collapsed ? (
            <span className="min-w-0">
              <span className="block text-[15px] leading-tight font-semibold tracking-tight text-foreground">
                Stockly
              </span>
              <span className="block text-xs text-muted-foreground">
                Gestión de stock
              </span>
            </span>
          ) : null}
        </Link>
        {showCollapseControl && !collapsed ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="ml-auto text-muted-foreground"
            onClick={onToggleCollapse}
            aria-label="Contraer menú lateral"
          >
            <PanelLeftCloseIcon />
          </Button>
        ) : null}
      </div>

      {showCollapseControl && collapsed ? (
        <div className="flex justify-center border-b border-border py-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
            onClick={onToggleCollapse}
            aria-label="Expandir menú lateral"
          >
            <PanelLeftOpenIcon />
          </Button>
        </div>
      ) : null}

      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2.5 py-3",
          collapsed && "px-2",
        )}
      >
        <div className="flex flex-col gap-2">
          {collapsed ? (
            <>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Link
                      href="/sales/new"
                      onClick={onNavigate}
                      aria-label="Nueva venta"
                      className={cn(
                        buttonVariants({ size: "lg" }),
                        "h-10 w-full justify-center px-0",
                      )}
                    />
                  }
                >
                  <ShoppingCartIcon />
                </TooltipTrigger>
                <TooltipContent side="right">Nueva venta</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Link
                      href="/products/new"
                      onClick={onNavigate}
                      aria-label="Nuevo producto"
                      className={cn(
                        buttonVariants({ variant: "outline", size: "lg" }),
                        "h-10 w-full justify-center border-line-strong bg-glass px-0",
                      )}
                    />
                  }
                >
                  <PackagePlusIcon />
                </TooltipTrigger>
                <TooltipContent side="right">Nuevo producto</TooltipContent>
              </Tooltip>
            </>
          ) : (
            <>
              <Link
                href="/sales/new"
                onClick={onNavigate}
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "w-full justify-start gap-2 px-3",
                )}
              >
                <ShoppingCartIcon data-icon="inline-start" />
                Nueva venta
              </Link>
              <Link
                href="/products/new"
                onClick={onNavigate}
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "w-full justify-start gap-2 border-line-strong bg-glass px-3 hover:bg-hover",
                )}
              >
                <PackagePlusIcon data-icon="inline-start" />
                Nuevo producto
              </Link>
            </>
          )}
        </div>

        <nav aria-label="Navegación principal" className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const active = isItemActive(item, pathname);
            const Icon = item.icon;
            const showBadge = Boolean(item.lowStockBadge && lowStockCount > 0);
            const link = (
              <Link
                key={collapsed ? undefined : item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex min-w-0 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "bg-panel text-brand shadow-[inset_0_0_0_1px_rgba(0,212,255,0.35)]"
                    : "text-muted-foreground hover:bg-glass hover:text-foreground",
                  collapsed && "justify-center px-0",
                )}
              >
                <Icon
                  className={cn(
                    "size-4 shrink-0",
                    active
                      ? "text-brand"
                      : "text-muted-foreground group-hover:text-foreground",
                  )}
                  aria-hidden
                />
                {!collapsed ? (
                  <span className="min-w-0 flex-1 text-left">{item.label}</span>
                ) : (
                  <span className="sr-only">{item.label}</span>
                )}
                {showBadge && !collapsed ? (
                  <span
                    className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-warning/15 px-1.5 text-xs font-semibold text-warning tabular-nums"
                    aria-label={`${lowStockCount} alertas de stock bajo`}
                  >
                    {lowStockCount}
                  </span>
                ) : null}
                {showBadge && collapsed ? (
                  <span
                    className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-warning text-[10px] leading-none font-bold text-deep"
                    aria-hidden
                  >
                    {lowStockCount}
                  </span>
                ) : null}
              </Link>
            );

            if (!collapsed) return link;

            return (
              <Tooltip key={item.href}>
                <TooltipTrigger render={<span className="block" />}>
                  {link}
                </TooltipTrigger>
                <TooltipContent side="right">
                  {item.label}
                  {showBadge ? ` · ${lowStockCount} alertas` : ""}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </nav>
      </div>

      <div
        className={cn(
          "shrink-0 border-t border-border p-2.5",
          collapsed && "flex justify-center p-2",
        )}
      >
        <UserMenu
          userName={userName}
          userRole={userRole}
          initials={initials}
          variant={collapsed ? "collapsed" : "sidebar"}
          onNavigate={onNavigate}
        />
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileOpenPath, setMobileOpenPath] = useState(pathname);
  const isMobileOpen = mobileOpen && mobileOpenPath === pathname;

  function openMobileMenu() {
    setMobileOpenPath(pathname);
    setMobileOpen(true);
  }

  function closeMobileMenu() {
    setMobileOpen(false);
  }

  const { data: productsData } = useProducts({ limit: 250 });
  const { data: profile } = useProfile();

  const lowStockCount =
    productsData?.data.filter((product) => needsStockAlert(product)).length ?? 0;
  const userName = profile?.name ?? "Sofía Gómez";
  const userRole = profile?.role ?? "Administradora";
  const initials = getInitials(userName);

  return (
    <div className="min-h-dvh bg-background">
      <aside
        className={cn(
          "print-hide fixed inset-y-0 left-0 z-40 hidden border-r border-border bg-deep transition-[width] duration-200 lg:block",
          desktopCollapsed ? "w-[72px]" : "w-60",
        )}
      >
        <SidebarBody
          collapsed={desktopCollapsed}
          lowStockCount={lowStockCount}
          userName={userName}
          userRole={userRole}
          onToggleCollapse={() => setDesktopCollapsed((value) => !value)}
          showCollapseControl
        />
      </aside>

      <div
        className={cn(
          "print-shell flex min-h-dvh min-w-0 flex-col transition-[padding] duration-200",
          desktopCollapsed ? "lg:pl-[72px]" : "lg:pl-60",
        )}
      >
        <header className="print-hide sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background/90 px-3 backdrop-blur sm:gap-3 sm:px-5 lg:px-6">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-muted-foreground lg:hidden"
            onClick={openMobileMenu}
            aria-label="Abrir menú de navegación"
          >
            <MenuIcon />
          </Button>

          <div className="min-w-0 flex-1">
            <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
              <span className="hidden sm:inline">Stockly</span>
              <span className="hidden text-muted-foreground sm:inline" aria-hidden>
                /
              </span>
              <span className="min-w-0 font-medium text-foreground">
                {getPageLabel(pathname)}
              </span>
            </p>
          </div>

          <Tooltip>
            <TooltipTrigger
              render={
                <Link
                  href="/notifications"
                  aria-label={
                    lowStockCount > 0
                      ? `Ver ${lowStockCount} alertas de stock`
                      : "Ver notificaciones"
                  }
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "icon" }),
                    "relative text-muted-foreground hover:text-foreground",
                  )}
                />
              }
            >
              <BellIcon />
              {lowStockCount > 0 ? (
                <span
                  className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-warning px-1 text-[10px] leading-none font-bold text-deep tabular-nums"
                  aria-hidden
                >
                  {lowStockCount}
                </span>
              ) : null}
            </TooltipTrigger>
            <TooltipContent>Notificaciones de stock</TooltipContent>
          </Tooltip>

          <UserMenu
            userName={userName}
            userRole={userRole}
            initials={initials}
            variant="header"
          />
        </header>

        <main className="min-w-0 flex-1">
          <div className="print-area mx-auto w-full max-w-[1400px] min-w-0 px-3 py-4 sm:px-5 sm:py-6 lg:px-6">
            {children}
          </div>
        </main>
      </div>

      <Sheet
        open={isMobileOpen}
        onOpenChange={(open) => {
          setMobileOpen(open);
          if (open) setMobileOpenPath(pathname);
        }}
      >
        <SheetContent
          side="left"
          showCloseButton={false}
          className="w-[280px] max-w-[85vw] gap-0 border-r border-border bg-deep p-0"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Menú de navegación</SheetTitle>
            <SheetDescription>Accesos principales de Stockly</SheetDescription>
          </SheetHeader>
          <SidebarBody
            collapsed={false}
            onNavigate={closeMobileMenu}
            lowStockCount={lowStockCount}
            userName={userName}
            userRole={userRole}
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}

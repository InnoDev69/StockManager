"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRightIcon,
  BellRingIcon,
  CheckCheckIcon,
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getApiErrorMessage,
  markAllNotificationsRead,
  markNotificationRead,
  resolveNotification,
} from "@/lib/api";
import { formatDate, formatQuantityShort } from "@/lib/format";
import { useNotifications } from "@/lib/hooks";
import type { StockNotification } from "@/lib/types";
import { cn } from "@/lib/utils";

type NotificationFilter = "active" | "resolved" | "all";

const FILTERS: Array<{ value: NotificationFilter; label: string }> = [
  { value: "active", label: "Activas" },
  { value: "resolved", label: "Resueltas" },
  { value: "all", label: "Todas" },
];

function matchesFilter(
  notification: StockNotification,
  filter: NotificationFilter,
): boolean {
  if (filter === "all") return true;
  return notification.status === filter;
}

export default function NotificationsPage() {
  const { data, isLoading, error } = useNotifications();
  const [filter, setFilter] = useState<NotificationFilter>("active");
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const notifications = data?.data ?? [];
  const counts: Record<NotificationFilter, number> = {
    active: notifications.filter((item) => item.status === "active").length,
    resolved: notifications.filter((item) => item.status === "resolved").length,
    all: notifications.length,
  };
  const unreadCount = notifications.filter((item) => !item.read).length;
  const visible = notifications.filter((item) => matchesFilter(item, filter));

  async function handleToggleRead(notification: StockNotification) {
    if (pendingId !== null) return;
    setPendingId(notification.id);
    try {
      await markNotificationRead(notification.id, !notification.read);
    } catch (caught) {
      toast.error(getApiErrorMessage(caught));
    } finally {
      setPendingId(null);
    }
  }

  async function handleResolve(notification: StockNotification) {
    if (pendingId !== null) return;
    setPendingId(notification.id);
    try {
      await resolveNotification(notification.id);
      toast.success(`Alerta resuelta: ${notification.product_name}`);
    } catch (caught) {
      toast.error(getApiErrorMessage(caught));
    } finally {
      setPendingId(null);
    }
  }

  async function handleMarkAllRead() {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      const result = await markAllNotificationsRead();
      toast.success(result.message ?? "Notificaciones marcadas como leídas");
    } catch (caught) {
      toast.error(getApiErrorMessage(caught));
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-5">
      <PageHeader
        title="Notificaciones"
        description="Alertas de stock bajo generadas automáticamente cuando un producto llega a su mínimo o se agota."
      />

      <Alert className="border-brand/25 bg-brand/10 text-brand">
        <InfoIcon />
        <AlertTitle>Como funcionan las alertas</AlertTitle>
        <AlertDescription className="text-muted-foreground">
          Cada producto genera una única alerta cuando su stock cae en el mínimo
          configurado o queda en cero. Si reponés el producto por encima del
          mínimo, la alerta queda recuperada y solo se reactiva si el stock vuelve
          a caer.
        </AlertDescription>
      </Alert>

      {error ? (
        <Alert variant="destructive" className="border-danger/30 bg-danger/10">
          <TriangleAlertIcon />
          <AlertTitle>No se pudieron cargar las notificaciones</AlertTitle>
          <AlertDescription>{getApiErrorMessage(error)}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
        <div className="flex min-w-0 flex-col gap-3 border-b border-border px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-foreground">
                Alertas de stock
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {isLoading
                  ? "Cargando alertas…"
                  : counts.active === 0
                    ? "Sin alertas activas."
                    : `${counts.active} ${counts.active === 1 ? "alerta activa" : "alertas activas"} · ${unreadCount} sin leer.`}
              </p>
            </div>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
              <BellRingIcon className="size-4" aria-hidden />
            </span>
          </div>

          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Filtrar notificaciones"
              className="flex min-w-0 flex-wrap items-center gap-1 rounded-lg border border-border bg-glass p-1"
            >
              {FILTERS.map((item) => {
                const active = filter === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilter(item.value)}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "bg-panel text-foreground shadow-[inset_0_0_0_1px_rgba(0,212,255,0.35)]"
                        : "text-muted-foreground hover:bg-hover hover:text-foreground",
                    )}
                  >
                    {item.label}
                    <span
                      className={cn(
                        "text-xs tabular-nums",
                        active ? "text-brand" : "text-muted-foreground",
                      )}
                    >
                      {counts[item.value]}
                    </span>
                  </button>
                );
              })}
            </div>

            {unreadCount > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 border-line-strong bg-glass whitespace-nowrap"
                onClick={() => void handleMarkAllRead()}
                disabled={markingAll}
              >
                <CheckCheckIcon data-icon="inline-start" />
                {markingAll ? "Marcando…" : "Marcar todas como leídas"}
              </Button>
            ) : null}
          </div>
        </div>

        {isLoading ? (
          <div className="flex flex-col gap-4 p-4 sm:p-5">
            {[0, 1, 2].map((index) => (
              <div key={index} className="flex items-start gap-3">
                <Skeleton className="size-9 shrink-0 rounded-lg" />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-32" />
                </div>
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <Empty className="border-0 py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CircleCheckIcon />
              </EmptyMedia>
              <EmptyTitle>
                {filter === "resolved"
                  ? "Todavía no hay alertas resueltas"
                  : filter === "active"
                    ? "No hay alertas activas"
                    : "No hay notificaciones"}
              </EmptyTitle>
              <EmptyDescription>
                {filter === "resolved"
                  ? "Cuando una alerta se resuelva o el stock se recupere, vas a verla acá."
                  : "Todos los productos tienen stock por encima de su mínimo configurado."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((notification) => {
              const isOut = notification.severity === "out";
              const isActive = notification.status === "active";
              const isUnread = !notification.read;
              const busy = pendingId === notification.id;
              return (
                <li
                  key={notification.id}
                  className={cn(
                    "flex min-w-0 flex-col gap-3 px-4 py-4 sm:px-5",
                    isActive && isUnread && "bg-brand/[0.03]",
                  )}
                >
                  <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className={cn(
                          "relative flex size-9 shrink-0 items-center justify-center rounded-lg",
                          !isActive
                            ? "bg-panel text-muted-foreground"
                            : isOut
                              ? "bg-danger/10 text-danger"
                              : "bg-warning/10 text-warning",
                        )}
                      >
                        <TriangleAlertIcon className="size-4" aria-hidden />
                        {isActive && isUnread ? (
                          <span
                            className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-card bg-brand"
                            aria-hidden
                          />
                        ) : null}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-pretty text-foreground">
                            {isOut ? "Producto sin stock" : "Stock bajo"}:{" "}
                            {notification.product_name}
                          </p>
                          {isActive && isUnread ? (
                            <Badge
                              variant="outline"
                              className="border-transparent bg-brand/12 text-brand"
                            >
                              Nueva
                            </Badge>
                          ) : null}
                          <Badge
                            variant="outline"
                            className={cn(
                              "border-transparent",
                              isActive
                                ? isOut
                                  ? "bg-danger/12 text-danger"
                                  : "bg-warning/12 text-warning"
                                : "bg-success/12 text-success",
                            )}
                          >
                            {isActive ? (isOut ? "Agotado" : "Activa") : "Resuelta"}
                          </Badge>
                          {isUnread ? (
                            <span className="sr-only">Notificación sin leer.</span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-sm text-pretty text-muted-foreground">
                          Stock actual:{" "}
                          <span
                            className={cn(
                              "font-medium tabular-nums",
                              isActive
                                ? isOut
                                  ? "text-danger"
                                  : "text-warning"
                                : "text-foreground",
                            )}
                          >
                            {formatQuantityShort(
                              notification.stock,
                              notification.unit,
                            )}
                          </span>{" "}
                          · Stock mínimo:{" "}
                          <span className="tabular-nums">
                            {formatQuantityShort(
                              notification.min_stock,
                              notification.unit,
                            )}
                          </span>
                          .
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Detectada el {formatDate(notification.triggered_at, true)}
                          {notification.times_triggered > 1
                            ? ` · Reactivada ${notification.times_triggered - 1} ${
                                notification.times_triggered - 1 === 1
                                  ? "vez"
                                  : "veces"
                              }`
                            : ""}
                          {!isActive && notification.resolved_at
                            ? ` · Resuelta el ${formatDate(notification.resolved_at, true)}`
                            : ""}
                          {!isActive && notification.recovered
                            ? " · El stock se recuperó por encima del mínimo."
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end sm:pl-3">
                      {isActive ? (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5 border-line-strong bg-glass whitespace-nowrap"
                            onClick={() => void handleToggleRead(notification)}
                            disabled={busy}
                          >
                            {isUnread ? "Marcar como leída" : "Marcar como no leída"}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            className="h-8 gap-1.5 whitespace-nowrap"
                            onClick={() => void handleResolve(notification)}
                            disabled={busy}
                          >
                            <CircleCheckIcon data-icon="inline-start" />
                            {busy ? "Resolviendo…" : "Resolver"}
                          </Button>
                        </>
                      ) : null}
                      <Link
                        href={`/products/${notification.product_id}`}
                        className={cn(
                          buttonVariants({ variant: "outline", size: "sm" }),
                          "h-8 gap-1.5 border-line-strong bg-glass whitespace-nowrap",
                        )}
                      >
                        Ver producto
                        <ArrowRightIcon data-icon="inline-end" />
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {counts.active > 0 ? (
        <div className="flex justify-end">
          <Link
            href="/inventory"
            className={cn(
              buttonVariants({ variant: "outline", size: "lg" }),
              "h-9 gap-2 border-line-strong bg-glass px-3",
            )}
          >
            <TriangleAlertIcon data-icon="inline-start" />
            Ver resumen de stock
          </Link>
        </div>
      ) : null}
    </div>
  );
}

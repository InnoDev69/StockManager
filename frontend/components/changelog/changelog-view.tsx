"use client";

import { CheckIcon, TriangleAlertIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getApiErrorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useChangelog } from "@/lib/hooks";

export function ChangelogView() {
  const { data: entries, isLoading, error } = useChangelog();
  const list = entries ?? [];
  const initialLoading = isLoading && !entries;

  return (
    <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-5">
      <PageHeader
        title="Novedades"
        description="Todo lo que fue cambiando en Stockly, versión por versión."
      />

      {error ? (
        <Alert variant="destructive" className="border-danger/30 bg-danger/10">
          <TriangleAlertIcon />
          <AlertTitle>No se pudieron cargar las novedades</AlertTitle>
          <AlertDescription>{getApiErrorMessage(error)}</AlertDescription>
        </Alert>
      ) : null}

      {initialLoading ? (
        <div className="flex flex-col gap-4">
          {[0, 1, 2].map((index) => (
            <Card
              key={index}
              className="min-w-0 gap-0 border border-border bg-card py-0 ring-0"
            >
              <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="mt-2 h-5 w-64" />
              </CardHeader>
              <CardContent className="flex flex-col gap-2 p-4 sm:p-5">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : list.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No pudimos traer las novedades ahora mismo. Probá de nuevo más tarde.
        </p>
      ) : (
        <ol className="flex flex-col gap-4">
          {list.map((entry, index) => (
            <li key={`${entry.version}-${entry.date}`}>
              <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
                <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <Badge
                      variant="outline"
                      className="border-transparent bg-brand/12 font-mono text-brand"
                    >
                      v{entry.version}
                    </Badge>
                    {index === 0 ? (
                      <Badge
                        variant="outline"
                        className="border-transparent bg-success/12 text-success"
                      >
                        Versión actual
                      </Badge>
                    ) : null}
                    <time
                      dateTime={entry.date}
                      className="ml-auto text-xs text-muted-foreground tabular-nums"
                    >
                      {formatDate(entry.date)}
                    </time>
                  </div>
                  <CardTitle className="mt-1 text-base font-semibold text-balance text-foreground">
                    {entry.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 sm:p-5">
                  <ul className="flex flex-col gap-2.5">
                    {entry.items.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-sm leading-relaxed text-pretty text-foreground"
                      >
                        <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
                          <CheckIcon className="size-3" aria-hidden />
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

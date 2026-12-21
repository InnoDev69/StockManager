import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface AuthShellProps {
  title: string;
  description: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthShell({
  title,
  description,
  children,
  footer,
}: AuthShellProps) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-deep px-4 py-10">
      <div className="w-full max-w-[420px]">
        <div className="mb-6 flex flex-col items-center gap-2.5 text-center">
          <span className="flex size-11 items-center justify-center rounded-xl bg-primary text-lg font-bold text-primary-foreground shadow-[0_0_0_1px_rgba(0,212,255,0.25)]">
            S
          </span>
          <div>
            <p className="text-base font-semibold tracking-tight text-foreground">
              Stockly
            </p>
            <p className="text-sm text-muted-foreground">
              Punto de venta e inventario
            </p>
          </div>
        </div>

        <Card className="min-w-0 gap-0 border border-line-strong bg-card py-0 shadow-2xl shadow-black/40 ring-0">
          <CardHeader className="border-b border-border px-5 py-4">
            <CardTitle className="text-lg font-semibold text-balance text-foreground">
              {title}
            </CardTitle>
            <CardDescription className="text-sm text-pretty text-muted-foreground">
              {description}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5">{children}</CardContent>
        </Card>

        {footer ? (
          <div className="mt-5 text-center text-sm text-muted-foreground">
            {footer}
          </div>
        ) : null}
      </div>
    </main>
  );
}

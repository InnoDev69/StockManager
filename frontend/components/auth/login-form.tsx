"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogInIcon, PlayIcon, TriangleAlertIcon } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { getApiErrorMessage, loginUser } from "@/lib/api";

interface LoginErrors {
  username?: string;
  password?: string;
  form?: string;
}

export function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<LoginErrors>({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: LoginErrors = {};
    if (!username.trim()) {
      next.username = "Ingresá tu usuario o correo electrónico.";
    }
    if (!password) {
      next.password = "Ingresá tu contraseña.";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      const result = await loginUser({ username: username.trim(), password });
      toast.success(`Bienvenido, ${result.user.username}`);
      router.push("/");
    } catch (caught) {
      const message = getApiErrorMessage(caught);
      setErrors({ form: message });
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {errors.form ? (
        <Alert
          variant="destructive"
          className="border-danger/30 bg-danger/10"
        >
          <TriangleAlertIcon />
          <AlertTitle>No se pudo iniciar sesión</AlertTitle>
          <AlertDescription>{errors.form}</AlertDescription>
        </Alert>
      ) : null}

      <FieldGroup className="gap-4">
        <Field data-invalid={errors.username ? true : undefined}>
          <FieldLabel htmlFor="login-username">Usuario o email</FieldLabel>
          <Input
            id="login-username"
            value={username}
            onChange={(event) => {
              setUsername(event.target.value);
              setErrors((prev) => ({
                ...prev,
                username: undefined,
                form: undefined,
              }));
            }}
            placeholder="admin o sofia@stockly.local"
            autoComplete="username"
            autoFocus
            aria-invalid={errors.username ? true : undefined}
            className="h-10 border-line-strong bg-glass"
          />
          {errors.username ? <FieldError>{errors.username}</FieldError> : null}
        </Field>

        <Field data-invalid={errors.password ? true : undefined}>
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor="login-password">Contraseña</FieldLabel>
            <Link
              href="/reset-password"
              className="rounded-sm text-xs text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              ¿Olvidaste tu contraseña?
            </Link>
          </div>
          <Input
            id="login-password"
            type="password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setErrors((prev) => ({
                ...prev,
                password: undefined,
                form: undefined,
              }));
            }}
            autoComplete="current-password"
            aria-invalid={errors.password ? true : undefined}
            className="h-10 border-line-strong bg-glass"
          />
          {errors.password ? (
            <FieldError>{errors.password}</FieldError>
          ) : (
            <FieldDescription>
              En la demo podés usar{" "}
              <code className="font-mono text-foreground">admin</code> /{" "}
              <code className="font-mono text-foreground">stockly123</code>.
            </FieldDescription>
          )}
        </Field>
      </FieldGroup>

      <Button
        type="submit"
        size="lg"
        className="h-10 w-full gap-2 px-4"
        disabled={submitting}
      >
        <LogInIcon data-icon="inline-start" />
        {submitting ? "Ingresando…" : "Iniciar sesión"}
      </Button>

      <Button
        type="button"
        variant="outline"
        size="lg"
        className="h-10 w-full gap-2 border-line-strong bg-glass px-4"
        onClick={() => router.push("/")}
      >
        <PlayIcon data-icon="inline-start" />
        Entrar en modo demo
      </Button>
    </form>
  );
}

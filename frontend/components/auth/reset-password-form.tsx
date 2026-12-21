"use client";

import { useState } from "react";
import Link from "next/link";
import { CircleCheckIcon, KeyRoundIcon, TriangleAlertIcon } from "lucide-react";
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
import { getApiErrorMessage, requestPasswordReset } from "@/lib/api";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ResetPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setError("Ingresá tu correo electrónico.");
      return;
    }
    if (!EMAIL_RE.test(trimmed)) {
      setError("Ingresá un correo electrónico válido.");
      return;
    }
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const result = await requestPasswordReset(trimmed);
      const message =
        result.message ??
        "Si el correo está registrado, vas a recibir un código para restablecer tu contraseña.";
      setFeedback(message);
      toast.success(message);
    } catch (caught) {
      const message = getApiErrorMessage(caught);
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {feedback ? (
        <Alert className="border-success/30 bg-success/10" role="status">
          <CircleCheckIcon />
          <AlertTitle className="text-success">Solicitud enviada</AlertTitle>
          <AlertDescription className="text-muted-foreground">
            {feedback}
          </AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert
          variant="destructive"
          className="border-danger/30 bg-danger/10"
        >
          <TriangleAlertIcon />
          <AlertTitle>No se pudo enviar la solicitud</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <FieldGroup className="gap-4">
        <Field data-invalid={error ? true : undefined}>
          <FieldLabel htmlFor="reset-email">Correo electrónico</FieldLabel>
          <Input
            id="reset-email"
            type="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError(null);
            }}
            placeholder="usuario@ejemplo.com"
            autoComplete="email"
            autoFocus
            aria-invalid={error ? true : undefined}
            className="h-10 border-line-strong bg-glass"
          />
          {error ? (
            <FieldError>{error}</FieldError>
          ) : (
            <FieldDescription>
              Te vamos a enviar un código para restablecer tu contraseña.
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
        <KeyRoundIcon data-icon="inline-start" />
        {submitting ? "Enviando…" : "Enviar instrucciones"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        <Link
          href="/login"
          className="rounded-sm font-medium text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          Volver al inicio de sesión
        </Link>
      </p>
    </form>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, UserPlusIcon } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { getApiErrorMessage, submitRegistration } from "@/lib/api";
import { cn } from "@/lib/utils";

interface RegisterErrors {
  username?: string;
  email?: string;
  password?: string;
  confirm?: string;
  form?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RegisterForm() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: RegisterErrors = {};
    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();

    if (!trimmedUsername) {
      next.username = "Ingresá un nombre de usuario.";
    } else if (trimmedUsername.length < 3) {
      next.username = "El usuario debe tener al menos 3 caracteres.";
    }
    if (!trimmedEmail) {
      next.email = "Ingresá un correo electrónico.";
    } else if (!EMAIL_RE.test(trimmedEmail)) {
      next.email = "Ingresá un correo electrónico válido.";
    }
    if (!password) {
      next.password = "Ingresá una contraseña.";
    } else if (password.length < 6) {
      next.password = "La contraseña debe tener al menos 6 caracteres.";
    }
    if (!confirmPassword) {
      next.confirm = "Repetí la contraseña.";
    } else if (password && confirmPassword !== password) {
      next.confirm = "Las contraseñas no coinciden.";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      const result = await submitRegistration({
        username: trimmedUsername,
        email: trimmedEmail,
        password,
        confirm_password: confirmPassword,
      });
      const message =
        result.message ??
        "Solicitud enviada. Un administrador debe aprobar tu cuenta.";
      setSuccessMessage(message);
      toast.success("Solicitud enviada correctamente");
    } catch (caught) {
      const message = getApiErrorMessage(caught);
      setErrors({ form: message });
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  if (successMessage) {
    return (
      <div className="flex flex-col gap-4">
        <Alert className="border-success/30 bg-success/10" role="status">
          <CircleCheckIcon />
          <AlertTitle className="text-success">
            Solicitud registrada
          </AlertTitle>
          <AlertDescription className="text-muted-foreground">
            {successMessage}
          </AlertDescription>
        </Alert>
        <Link
          href="/login"
          className={cn(buttonVariants({ size: "lg" }), "h-10 w-full justify-center")}
        >
          Volver al inicio de sesión
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <Alert className="border-warning/30 bg-warning/10">
        <InfoIcon className="text-warning" />
        <AlertTitle className="text-foreground">
          Cuentas pendientes de aprobación
        </AlertTitle>
        <AlertDescription className="text-muted-foreground">
          Las cuentas nuevas quedan pendientes de aprobación por un
          administrador. Vas a poder iniciar sesión cuando tu solicitud sea
          aprobada.
        </AlertDescription>
      </Alert>

      {errors.form ? (
        <Alert
          variant="destructive"
          className="border-danger/30 bg-danger/10"
        >
          <TriangleAlertIcon />
          <AlertTitle>No se pudo enviar la solicitud</AlertTitle>
          <AlertDescription>{errors.form}</AlertDescription>
        </Alert>
      ) : null}

      <FieldGroup className="gap-4">
        <Field data-invalid={errors.username ? true : undefined}>
          <FieldLabel htmlFor="register-username">Usuario</FieldLabel>
          <Input
            id="register-username"
            value={username}
            onChange={(event) => {
              setUsername(event.target.value);
              setErrors((prev) => ({
                ...prev,
                username: undefined,
                form: undefined,
              }));
            }}
            placeholder="ej: juan_perez"
            autoComplete="username"
            autoFocus
            aria-invalid={errors.username ? true : undefined}
            className="h-10 border-line-strong bg-glass"
          />
          {errors.username ? <FieldError>{errors.username}</FieldError> : null}
        </Field>

        <Field data-invalid={errors.email ? true : undefined}>
          <FieldLabel htmlFor="register-email">Email</FieldLabel>
          <Input
            id="register-email"
            type="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setErrors((prev) => ({
                ...prev,
                email: undefined,
                form: undefined,
              }));
            }}
            placeholder="ej: juan@empresa.com"
            autoComplete="email"
            aria-invalid={errors.email ? true : undefined}
            className="h-10 border-line-strong bg-glass"
          />
          {errors.email ? <FieldError>{errors.email}</FieldError> : null}
        </Field>

        <Field data-invalid={errors.password ? true : undefined}>
          <FieldLabel htmlFor="register-password">Contraseña</FieldLabel>
          <Input
            id="register-password"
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
            autoComplete="new-password"
            aria-invalid={errors.password ? true : undefined}
            className="h-10 border-line-strong bg-glass"
          />
          {errors.password ? (
            <FieldError>{errors.password}</FieldError>
          ) : (
            <FieldDescription>Mínimo 6 caracteres.</FieldDescription>
          )}
        </Field>

        <Field data-invalid={errors.confirm ? true : undefined}>
          <FieldLabel htmlFor="register-confirm">Confirmar contraseña</FieldLabel>
          <Input
            id="register-confirm"
            type="password"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              setErrors((prev) => ({
                ...prev,
                confirm: undefined,
                form: undefined,
              }));
            }}
            autoComplete="new-password"
            aria-invalid={errors.confirm ? true : undefined}
            className="h-10 border-line-strong bg-glass"
          />
          {errors.confirm ? <FieldError>{errors.confirm}</FieldError> : null}
        </Field>
      </FieldGroup>

      <Button
        type="submit"
        size="lg"
        className="h-10 w-full gap-2 px-4"
        disabled={submitting}
      >
        <UserPlusIcon data-icon="inline-start" />
        {submitting ? "Enviando solicitud…" : "Solicitar cuenta"}
      </Button>
    </form>
  );
}

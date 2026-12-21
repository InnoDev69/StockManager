"use client";

import { useState } from "react";
import { KeyRoundIcon, TriangleAlertIcon } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { getApiErrorMessage, resetUserPassword } from "@/lib/api";
import type { AppUser } from "@/lib/types";

interface PasswordErrors {
  password?: string;
  confirm?: string;
  form?: string;
}

export function UserPasswordDialog({
  user,
  onClose,
}: {
  user: AppUser;
  onClose: () => void;
}) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<PasswordErrors>({});
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: PasswordErrors = {};
    if (!password) {
      next.password = "Ingresá una contraseña nueva.";
    } else if (password.length < 6) {
      next.password = "La contraseña debe tener al menos 6 caracteres.";
    }
    if (!confirmPassword) {
      next.confirm = "Repetí la contraseña nueva.";
    } else if (password && confirmPassword !== password) {
      next.confirm = "Las contraseñas no coinciden.";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    try {
      await resetUserPassword(user.id, password);
      toast.success(`Contraseña de ${user.username} actualizada`);
      onClose();
    } catch (caught) {
      const message = getApiErrorMessage(caught);
      setErrors({ form: message });
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex w-[calc(100%-1.5rem)] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden border border-line-strong bg-card p-0 text-card-foreground sm:max-w-md"
      >
        <DialogHeader className="border-b border-border px-4 py-3.5 sm:px-5">
          <DialogTitle className="text-base font-semibold text-foreground">
            Restablecer contraseña
          </DialogTitle>
          <DialogDescription className="text-sm text-pretty text-muted-foreground">
            Definí una contraseña nueva para{" "}
            <span className="font-medium text-foreground">{user.username}</span>{" "}
            ({user.email}).
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col gap-4 px-4 py-4 sm:px-5"
        >
          {errors.form ? (
            <Alert
              variant="destructive"
              className="border-danger/30 bg-danger/10"
            >
              <TriangleAlertIcon />
              <AlertTitle>No se pudo cambiar la contraseña</AlertTitle>
              <AlertDescription>{errors.form}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup className="gap-4">
            <Field data-invalid={errors.password ? true : undefined}>
              <FieldLabel htmlFor="reset-user-password">
                Nueva contraseña{" "}
                <span className="text-danger" aria-hidden>
                  *
                </span>
              </FieldLabel>
              <Input
                id="reset-user-password"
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
                autoFocus
                aria-invalid={errors.password ? true : undefined}
                className="h-9 border-line-strong bg-glass"
              />
              {errors.password ? (
                <FieldError>{errors.password}</FieldError>
              ) : (
                <FieldDescription>Mínimo 6 caracteres.</FieldDescription>
              )}
            </Field>

            <Field data-invalid={errors.confirm ? true : undefined}>
              <FieldLabel htmlFor="reset-user-password-confirm">
                Confirmar contraseña{" "}
                <span className="text-danger" aria-hidden>
                  *
                </span>
              </FieldLabel>
              <Input
                id="reset-user-password-confirm"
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
                className="h-9 border-line-strong bg-glass"
              />
              {errors.confirm ? <FieldError>{errors.confirm}</FieldError> : null}
            </Field>
          </FieldGroup>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-10 border-line-strong bg-glass"
              onClick={onClose}
              disabled={saving}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="lg"
              className="h-10 gap-2 px-4"
              disabled={saving}
            >
              <KeyRoundIcon data-icon="inline-start" />
              {saving ? "Actualizando…" : "Restablecer contraseña"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

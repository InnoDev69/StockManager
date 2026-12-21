"use client";

import { useState } from "react";
import { CheckIcon, TriangleAlertIcon } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createUser, getApiErrorMessage, updateUser } from "@/lib/api";
import type { AppUser, UserRole } from "@/lib/types";

const ROLE_OPTIONS: Array<{ label: string; value: UserRole }> = [
  { label: "Administrador", value: "Administrador" },
  { label: "Operador", value: "Operador" },
];

const STATUS_OPTIONS = [
  { label: "Activo", value: "1" },
  { label: "Inactivo", value: "0" },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface FormErrors {
  username?: string;
  email?: string;
  password?: string;
  form?: string;
}

export function UserFormDialog({
  user,
  onClose,
}: {
  user: AppUser | null;
  onClose: () => void;
}) {
  const isEdit = user !== null;
  const [username, setUsername] = useState(user?.username ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>(user?.role ?? "Operador");
  const [status, setStatus] = useState<"1" | "0">(
    user?.status === 0 ? "0" : "1",
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: FormErrors = {};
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
    if (!isEdit) {
      if (!password) {
        next.password = "Ingresá una contraseña.";
      } else if (password.length < 6) {
        next.password = "La contraseña debe tener al menos 6 caracteres.";
      }
    } else if (password && password.length < 6) {
      next.password = "La contraseña debe tener al menos 6 caracteres.";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    try {
      if (isEdit) {
        await updateUser(user.id, {
          username: trimmedUsername,
          email: trimmedEmail,
          role,
          status: status === "1" ? 1 : 0,
          ...(password ? { password } : {}),
        });
        toast.success("Usuario actualizado correctamente");
      } else {
        await createUser({
          username: trimmedUsername,
          email: trimmedEmail,
          password,
          role,
          status: status === "1" ? 1 : 0,
        });
        toast.success("Usuario creado correctamente");
      }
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
            {isEdit ? "Editar usuario" : "Nuevo usuario"}
          </DialogTitle>
          <DialogDescription className="text-sm text-pretty text-muted-foreground">
            {isEdit
              ? "Actualizá los datos, el rol y el estado del usuario."
              : "Creá una cuenta activa con acceso a Stockly."}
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
              <AlertTitle>No se pudo guardar el usuario</AlertTitle>
              <AlertDescription>{errors.form}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup className="gap-4">
            <Field data-invalid={errors.username ? true : undefined}>
              <FieldLabel htmlFor="user-username">
                Usuario{" "}
                <span className="text-danger" aria-hidden>
                  *
                </span>
              </FieldLabel>
              <Input
                id="user-username"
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
                autoComplete="off"
                aria-invalid={errors.username ? true : undefined}
                className="h-9 border-line-strong bg-glass"
              />
              {errors.username ? (
                <FieldError>{errors.username}</FieldError>
              ) : null}
            </Field>

            <Field data-invalid={errors.email ? true : undefined}>
              <FieldLabel htmlFor="user-email">
                Correo electrónico{" "}
                <span className="text-danger" aria-hidden>
                  *
                </span>
              </FieldLabel>
              <Input
                id="user-email"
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
                autoComplete="off"
                aria-invalid={errors.email ? true : undefined}
                className="h-9 border-line-strong bg-glass"
              />
              {errors.email ? <FieldError>{errors.email}</FieldError> : null}
            </Field>

            <Field data-invalid={errors.password ? true : undefined}>
              <FieldLabel htmlFor="user-password">
                Contraseña{" "}
                {isEdit ? (
                  <span className="text-muted-foreground">(opcional)</span>
                ) : (
                  <span className="text-danger" aria-hidden>
                    *
                  </span>
                )}
              </FieldLabel>
              <Input
                id="user-password"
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
                className="h-9 border-line-strong bg-glass"
              />
              {errors.password ? (
                <FieldError>{errors.password}</FieldError>
              ) : (
                <FieldDescription>
                  {isEdit
                    ? "Dejá el campo vacío para conservar la contraseña actual."
                    : "Mínimo 6 caracteres."}
                </FieldDescription>
              )}
            </Field>

            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="user-role">Rol</FieldLabel>
                <Select
                  items={ROLE_OPTIONS}
                  value={role}
                  onValueChange={(value) => {
                    if (value) setRole(value as UserRole);
                  }}
                >
                  <SelectTrigger
                    id="user-role"
                    className="h-9 w-full border-line-strong bg-glass"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {ROLE_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel htmlFor="user-status">Estado</FieldLabel>
                <Select
                  items={STATUS_OPTIONS}
                  value={status}
                  onValueChange={(value) => {
                    if (value) setStatus(value as "1" | "0");
                  }}
                >
                  <SelectTrigger
                    id="user-status"
                    className="h-9 w-full border-line-strong bg-glass"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {STATUS_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </div>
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
              <CheckIcon data-icon="inline-start" />
              {saving
                ? "Guardando…"
                : isEdit
                  ? "Guardar cambios"
                  : "Crear usuario"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useState } from "react";
import {
  CheckIcon,
  LockKeyholeIcon,
  MailIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  changePassword,
  getApiErrorMessage,
  resetDemoData,
  updateProfile,
} from "@/lib/api";
import { useProfile } from "@/lib/hooks";

interface PasswordErrors {
  current?: string;
  next?: string;
  confirm?: string;
  form?: string;
}

export default function SettingsPage() {
  const { data: profile, isLoading, error } = useProfile();

  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const email = emailDraft ?? profile?.email ?? "";
  const [emailError, setEmailError] = useState<string | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordErrors, setPasswordErrors] = useState<PasswordErrors>({});
  const [passwordSaving, setPasswordSaving] = useState(false);

  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  async function handleProfileSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError("Ingresá un correo electrónico válido.");
      return;
    }
    setProfileSaving(true);
    setEmailError(null);
    try {
      await updateProfile({ email: trimmed });
      setEmailDraft(null);
      toast.success("Perfil actualizado correctamente");
    } catch (caught) {
      const message = getApiErrorMessage(caught);
      setEmailError(message);
      toast.error(message);
    } finally {
      setProfileSaving(false);
    }
  }

  async function handlePasswordSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors: PasswordErrors = {};
    if (!currentPassword) {
      errors.current = "Ingresá tu contraseña actual.";
    }
    if (!newPassword) {
      errors.next = "Ingresá una nueva contraseña.";
    } else if (newPassword.length < 6) {
      errors.next = "La nueva contraseña debe tener al menos 6 caracteres.";
    } else if (currentPassword && newPassword === currentPassword) {
      errors.next = "La nueva contraseña debe ser distinta a la actual.";
    }
    if (!confirmPassword) {
      errors.confirm = "Repetí la nueva contraseña.";
    } else if (newPassword && confirmPassword !== newPassword) {
      errors.confirm = "Las contraseñas no coinciden.";
    }
    setPasswordErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setPasswordSaving(true);
    try {
      await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordErrors({});
      toast.success("Contraseña actualizada correctamente");
    } catch (caught) {
      const message = getApiErrorMessage(caught);
      setPasswordErrors({ form: message });
      toast.error(message);
    } finally {
      setPasswordSaving(false);
    }
  }

  async function handleResetDemo() {
    if (resetting) return;
    setResetting(true);
    try {
      await resetDemoData();
      toast.success("Datos de demostración restablecidos");
      setResetOpen(false);
    } catch (caught) {
      toast.error(getApiErrorMessage(caught));
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-5">
      <PageHeader
        title="Configuración"
        description="Datos del perfil, seguridad de la cuenta y administración de los datos de demostración."
      />

      {error ? (
        <Alert variant="destructive" className="border-danger/30 bg-danger/10">
          <TriangleAlertIcon />
          <AlertTitle>No se pudo cargar el perfil</AlertTitle>
          <AlertDescription>{getApiErrorMessage(error)}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
        <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2">
            <MailIcon className="size-4 text-brand" aria-hidden />
            <CardTitle className="text-base font-semibold text-foreground">
              Perfil
            </CardTitle>
          </div>
          <CardDescription className="text-sm text-muted-foreground">
            Información de la cuenta con la que operás en Stockly.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          {isLoading ? (
            <div className="flex flex-col gap-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <form onSubmit={handleProfileSubmit} noValidate className="flex flex-col gap-4">
              <FieldGroup className="gap-4">
                <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="profile-name">Nombre completo</FieldLabel>
                    <Input
                      id="profile-name"
                      value={profile?.name ?? ""}
                      readOnly
                      className="h-9 border-border bg-glass/60 text-muted-foreground"
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="profile-role">Rol</FieldLabel>
                    <Input
                      id="profile-role"
                      value={profile?.role ?? ""}
                      readOnly
                      className="h-9 border-border bg-glass/60 text-muted-foreground"
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="profile-username">Usuario</FieldLabel>
                    <Input
                      id="profile-username"
                      value={profile?.username ?? ""}
                      readOnly
                      className="h-9 border-border bg-glass/60 font-mono text-muted-foreground"
                    />
                  </Field>
                  <Field data-invalid={emailError ? true : undefined}>
                    <FieldLabel htmlFor="profile-email">Correo electrónico</FieldLabel>
                    <Input
                      id="profile-email"
                      type="email"
                      value={email}
                      onChange={(event) => {
                        setEmailDraft(event.target.value);
                        setEmailError(null);
                      }}
                      placeholder="usuario@ejemplo.com"
                      autoComplete="email"
                      aria-invalid={emailError ? true : undefined}
                      className="h-9 border-line-strong bg-glass"
                    />
                    {emailError ? <FieldError>{emailError}</FieldError> : null}
                  </Field>
                </div>
              </FieldGroup>
              <div className="flex justify-end">
                <Button
                  type="submit"
                  size="lg"
                  className="h-10 gap-2 px-4"
                  disabled={profileSaving}
                >
                  <CheckIcon data-icon="inline-start" />
                  {profileSaving ? "Guardando…" : "Guardar perfil"}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
        <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2">
            <LockKeyholeIcon className="size-4 text-brand" aria-hidden />
            <CardTitle className="text-base font-semibold text-foreground">
              Contraseña
            </CardTitle>
          </div>
          <CardDescription className="text-sm text-muted-foreground">
            Cambiá la contraseña de acceso. La nueva debe tener al menos 6
            caracteres.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          <form onSubmit={handlePasswordSubmit} noValidate className="flex flex-col gap-4">
            {passwordErrors.form ? (
              <Alert variant="destructive" className="border-danger/30 bg-danger/10">
                <TriangleAlertIcon />
                <AlertTitle>No se pudo cambiar la contraseña</AlertTitle>
                <AlertDescription>{passwordErrors.form}</AlertDescription>
              </Alert>
            ) : null}
            <FieldGroup className="gap-4">
              <Field data-invalid={passwordErrors.current ? true : undefined}>
                <FieldLabel htmlFor="current-password">
                  Contraseña actual{" "}
                  <span className="text-danger" aria-hidden>
                    *
                  </span>
                </FieldLabel>
                <Input
                  id="current-password"
                  type="password"
                  value={currentPassword}
                  onChange={(event) => {
                    setCurrentPassword(event.target.value);
                    setPasswordErrors((prev) => ({
                      ...prev,
                      current: undefined,
                      form: undefined,
                    }));
                  }}
                  autoComplete="current-password"
                  aria-invalid={passwordErrors.current ? true : undefined}
                  className="h-9 border-line-strong bg-glass"
                />
                {passwordErrors.current ? (
                  <FieldError>{passwordErrors.current}</FieldError>
                ) : (
                  <FieldDescription>
                    En la demo, la contraseña inicial es{" "}
                    <code className="font-mono text-foreground">
                      stockly123
                    </code>
                    .
                  </FieldDescription>
                )}
              </Field>
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <Field data-invalid={passwordErrors.next ? true : undefined}>
                  <FieldLabel htmlFor="new-password">
                    Nueva contraseña{" "}
                    <span className="text-danger" aria-hidden>
                      *
                    </span>
                  </FieldLabel>
                  <Input
                    id="new-password"
                    type="password"
                    value={newPassword}
                    onChange={(event) => {
                      setNewPassword(event.target.value);
                      setPasswordErrors((prev) => ({
                        ...prev,
                        next: undefined,
                        form: undefined,
                      }));
                    }}
                    autoComplete="new-password"
                    aria-invalid={passwordErrors.next ? true : undefined}
                    className="h-9 border-line-strong bg-glass"
                  />
                  {passwordErrors.next ? (
                    <FieldError>{passwordErrors.next}</FieldError>
                  ) : null}
                </Field>
                <Field data-invalid={passwordErrors.confirm ? true : undefined}>
                  <FieldLabel htmlFor="confirm-password">
                    Confirmar nueva contraseña{" "}
                    <span className="text-danger" aria-hidden>
                      *
                    </span>
                  </FieldLabel>
                  <Input
                    id="confirm-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => {
                      setConfirmPassword(event.target.value);
                      setPasswordErrors((prev) => ({
                        ...prev,
                        confirm: undefined,
                        form: undefined,
                      }));
                    }}
                    autoComplete="new-password"
                    aria-invalid={passwordErrors.confirm ? true : undefined}
                    className="h-9 border-line-strong bg-glass"
                  />
                  {passwordErrors.confirm ? (
                    <FieldError>{passwordErrors.confirm}</FieldError>
                  ) : null}
                </Field>
              </div>
            </FieldGroup>
            <div className="flex justify-end">
              <Button
                type="submit"
                size="lg"
                className="h-10 gap-2 px-4"
                disabled={passwordSaving}
              >
                <ShieldCheckIcon data-icon="inline-start" />
                {passwordSaving ? "Actualizando…" : "Actualizar contraseña"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
        <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2">
            <RotateCcwIcon className="size-4 text-warning" aria-hidden />
            <CardTitle className="text-base font-semibold text-foreground">
              Datos de demostración
            </CardTitle>
          </div>
          <CardDescription className="text-sm text-pretty text-muted-foreground">
            En modo demo, los productos, ventas y clientes se guardan en este
            navegador. Podés restablecerlos para volver a los datos de ejemplo.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <p className="text-sm text-pretty text-muted-foreground">
            Se borrarán los cambios locales: productos creados, ventas
            registradas, pagos y movimientos de stock.
          </p>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-10 shrink-0 gap-2 border-danger/40 bg-danger/5 px-4 text-danger hover:bg-danger/15 hover:text-danger"
            onClick={() => setResetOpen(true)}
          >
            <RotateCcwIcon data-icon="inline-start" />
            Restablecer datos
          </Button>
        </CardContent>
      </Card>

      <Dialog
        open={resetOpen}
        onOpenChange={(open) => {
          if (!resetting) setResetOpen(open);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="flex w-[calc(100%-1.5rem)] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden border border-line-strong bg-card p-0 text-card-foreground sm:max-w-md"
        >
          <DialogHeader className="border-b border-border px-4 py-3.5 sm:px-5">
            <DialogTitle className="text-base font-semibold text-foreground">
              ¿Restablecer datos de demostración?
            </DialogTitle>
            <DialogDescription className="text-sm text-pretty text-muted-foreground">
              Se borrarán los productos, ventas, clientes y movimientos creados
              en este navegador, y se restaurarán los datos de ejemplo.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mx-0 mb-0 gap-2 rounded-b-xl border-t border-border bg-card px-4 py-3 sm:justify-end sm:px-5">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-10 border-line-strong bg-glass sm:min-w-28"
              onClick={() => setResetOpen(false)}
              disabled={resetting}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="lg"
              className="h-10 gap-2 sm:min-w-40"
              onClick={handleResetDemo}
              disabled={resetting}
            >
              <RotateCcwIcon data-icon="inline-start" />
              {resetting ? "Restableciendo…" : "Restablecer datos"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

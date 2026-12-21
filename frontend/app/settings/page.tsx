"use client";

import { useRef, useState } from "react";
import {
  CheckIcon,
  DownloadIcon,
  KeyRoundIcon,
  LockKeyholeIcon,
  MailIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  TriangleAlertIcon,
  UploadIcon,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
  checkForUpdates,
  exportBackupJson,
  getApiErrorMessage,
  resetDemoData,
  restoreBackupJson,
  saveLicenseKey,
  updateProfile,
} from "@/lib/api";
import { downloadFile } from "@/lib/download";
import { formatDate, todayDateInput } from "@/lib/format";
import { useLicenseInfo, useProfile } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { APP_VERSION } from "@/lib/version";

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

  const { data: license } = useLicenseInfo();

  const restoreInputRef = useRef<HTMLInputElement>(null);
  const [backupExporting, setBackupExporting] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<{
    name: string;
    text: string;
  } | null>(null);
  const [restoring, setRestoring] = useState(false);

  const [licenseKey, setLicenseKey] = useState("");
  const [licenseError, setLicenseError] = useState<string | null>(null);
  const [savingLicense, setSavingLicense] = useState(false);

  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);
  const [updateCheckedAt, setUpdateCheckedAt] = useState<string | null>(null);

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

  async function handleBackupExport() {
    if (backupExporting) return;
    setBackupExporting(true);
    try {
      const json = await exportBackupJson();
      downloadFile(
        `stockly-respaldo-${todayDateInput()}.json`,
        json,
        "application/json;charset=utf-8;",
      );
      toast.success("Respaldo exportado correctamente");
    } catch (caught) {
      toast.error(getApiErrorMessage(caught));
    } finally {
      setBackupExporting(false);
    }
  }

  async function handleRestoreFile(file: File | undefined) {
    if (!file) return;
    if (!/\.json$/i.test(file.name)) {
      toast.error("Seleccioná un archivo de respaldo con extensión .json.");
      if (restoreInputRef.current) restoreInputRef.current.value = "";
      return;
    }
    try {
      const text = await file.text();
      setRestoreTarget({ name: file.name, text });
    } catch {
      toast.error(
        "No se pudo leer el archivo. Verificá que sea un respaldo JSON de Stockly.",
      );
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = "";
    }
  }

  async function handleConfirmRestore() {
    if (!restoreTarget || restoring) return;
    setRestoring(true);
    try {
      const result = await restoreBackupJson(restoreTarget.text);
      toast.success(result.message ?? "Respaldo restaurado correctamente");
      setRestoreTarget(null);
    } catch (caught) {
      toast.error(getApiErrorMessage(caught));
    } finally {
      setRestoring(false);
    }
  }

  async function handleSaveLicense(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = licenseKey.trim();
    if (key.length < 8) {
      setLicenseError(
        "La clave de licencia debe tener al menos 8 caracteres.",
      );
      return;
    }
    setSavingLicense(true);
    setLicenseError(null);
    try {
      const info = await saveLicenseKey(key);
      setLicenseKey("");
      toast.success(
        info.status === "activa"
          ? "Licencia activada correctamente"
          : "Clave de licencia guardada",
      );
    } catch (caught) {
      const message = getApiErrorMessage(caught);
      setLicenseError(message);
      toast.error(message);
    } finally {
      setSavingLicense(false);
    }
  }

  async function handleCheckUpdates() {
    if (checkingUpdates) return;
    setCheckingUpdates(true);
    setUpdateMessage(null);
    try {
      const result = await checkForUpdates();
      const message = result.update_available
        ? result.message ||
          `Hay una versión nueva disponible: ${result.latest_version}.`
        : result.message;
      setUpdateMessage(message);
      setUpdateCheckedAt(result.checked_at);
      toast.success(message);
    } catch (caught) {
      const message = getApiErrorMessage(caught);
      setUpdateMessage(message);
      toast.error(message);
    } finally {
      setCheckingUpdates(false);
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
            <DownloadIcon className="size-4 text-brand" aria-hidden />
            <CardTitle className="text-base font-semibold text-foreground">
              Respaldo y restauración
            </CardTitle>
          </div>
          <CardDescription className="text-sm text-pretty text-muted-foreground">
            Exportá una copia completa de productos, ventas, clientes y
            usuarios en formato JSON, o restaurá un respaldo anterior.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <p className="text-sm text-pretty text-muted-foreground">
            La restauración reemplaza todos los datos actuales por los del
            archivo elegido. Siempre vas a ver una confirmación antes de
            continuar.
          </p>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-10 gap-2 border-line-strong bg-glass px-4"
              onClick={() => void handleBackupExport()}
              disabled={backupExporting}
            >
              <DownloadIcon data-icon="inline-start" />
              {backupExporting ? "Exportando…" : "Exportar respaldo JSON"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-10 gap-2 border-line-strong bg-glass px-4"
              onClick={() => restoreInputRef.current?.click()}
            >
              <UploadIcon data-icon="inline-start" />
              Restaurar respaldo
            </Button>
            <input
              ref={restoreInputRef}
              type="file"
              accept=".json,application/json"
              aria-label="Seleccionar archivo de respaldo"
              className="sr-only"
              onChange={(event) =>
                void handleRestoreFile(event.target.files?.[0])
              }
            />
          </div>
        </CardContent>
      </Card>

      <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
        <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2">
            <ShieldCheckIcon className="size-4 text-brand" aria-hidden />
            <CardTitle className="text-base font-semibold text-foreground">
              Actualizaciones y licencia
            </CardTitle>
          </div>
          <CardDescription className="text-sm text-pretty text-muted-foreground">
            Consultá la versión instalada, el estado de la licencia y buscá
            actualizaciones disponibles.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 p-4 sm:p-5">
          <dl className="grid min-w-0 gap-3 sm:grid-cols-2">
            <div className="min-w-0 rounded-lg border border-border bg-glass px-3 py-2.5">
              <dt className="text-xs text-muted-foreground">
                Versión instalada
              </dt>
              <dd className="mt-1 font-mono text-sm font-medium text-foreground">
                v{license?.app_version ?? APP_VERSION}
              </dd>
            </div>
            <div className="min-w-0 rounded-lg border border-border bg-glass px-3 py-2.5">
              <dt className="text-xs text-muted-foreground">
                Estado de licencia
              </dt>
              <dd className="mt-1 flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className={cn(
                    "border-transparent",
                    license?.status === "activa"
                      ? "bg-success/12 text-success"
                      : "bg-warning/12 text-warning",
                  )}
                >
                  {license?.status === "activa"
                    ? "Licencia activa"
                    : "Modo demo"}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {license?.plan ?? "Demostración"}
                </span>
              </dd>
            </div>
          </dl>

          <form
            onSubmit={handleSaveLicense}
            noValidate
            className="flex flex-col gap-3"
          >
            <Field data-invalid={licenseError ? true : undefined}>
              <FieldLabel htmlFor="license-key">
                Clave de licencia{" "}
                <span className="font-normal text-muted-foreground">
                  (opcional)
                </span>
              </FieldLabel>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="license-key"
                  value={licenseKey}
                  onChange={(event) => {
                    setLicenseKey(event.target.value);
                    setLicenseError(null);
                  }}
                  placeholder={
                    license?.key ? "Clave activa guardada" : "XXXX-XXXX-XXXX-XXXX"
                  }
                  autoComplete="off"
                  aria-invalid={licenseError ? true : undefined}
                  className="h-9 border-line-strong bg-glass font-mono sm:flex-1"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="lg"
                  className="h-9 shrink-0 gap-2 border-line-strong bg-glass px-3"
                  disabled={savingLicense}
                >
                  <KeyRoundIcon data-icon="inline-start" />
                  {savingLicense ? "Guardando…" : "Guardar clave"}
                </Button>
              </div>
              {licenseError ? (
                <FieldError>{licenseError}</FieldError>
              ) : (
                <FieldDescription>
                  En la demo la licencia se simula localmente: cualquier clave
                  de al menos 8 caracteres activa el estado de licencia.
                </FieldDescription>
              )}
            </Field>
          </form>

          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-pretty text-muted-foreground">
                Buscá si hay una versión más reciente de Stockly disponible.
              </p>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="h-10 shrink-0 gap-2 border-line-strong bg-glass px-4"
                onClick={() => void handleCheckUpdates()}
                disabled={checkingUpdates}
              >
                <RefreshCwIcon
                  data-icon="inline-start"
                  className={checkingUpdates ? "animate-spin" : undefined}
                />
                {checkingUpdates ? "Buscando…" : "Buscar actualizaciones"}
              </Button>
            </div>
            <p
              role="status"
              aria-live="polite"
              className="text-sm text-pretty text-muted-foreground"
            >
              {updateMessage ?? "Todavía no se buscaron actualizaciones."}
              {updateCheckedAt
                ? ` Última verificación: ${formatDate(updateCheckedAt, true)}.`
                : ""}
            </p>
          </div>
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
        open={restoreTarget !== null}
        onOpenChange={(open) => {
          if (!open && !restoring) setRestoreTarget(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="flex w-[calc(100%-1.5rem)] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden border border-line-strong bg-card p-0 text-card-foreground sm:max-w-md"
        >
          <DialogHeader className="border-b border-border px-4 py-3.5 sm:px-5">
            <DialogTitle className="text-base font-semibold text-foreground">
              ¿Restaurar este respaldo?
            </DialogTitle>
            <DialogDescription className="text-sm text-pretty text-muted-foreground">
              Se reemplazarán todos los datos actuales por los del archivo{" "}
              <span className="font-medium break-all text-foreground">
                {restoreTarget?.name}
              </span>
              . Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mx-0 mb-0 gap-2 rounded-b-xl border-t border-border bg-card px-4 py-3 sm:justify-end sm:px-5">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-10 border-line-strong bg-glass sm:min-w-28"
              onClick={() => setRestoreTarget(null)}
              disabled={restoring}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="lg"
              className="h-10 gap-2 sm:min-w-40"
              onClick={() => void handleConfirmRestore()}
              disabled={restoring}
            >
              <UploadIcon data-icon="inline-start" />
              {restoring ? "Restaurando…" : "Restaurar respaldo"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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

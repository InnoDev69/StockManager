"use client"

import { useState } from "react"
import { CircleCheck, DatabaseBackup, Info, RotateCcw, Save, Store, UserRound } from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ConfirmDialog, PageHeader } from "@/components/shared"
import { parseDecimalInput } from "@/lib/format"
import { useStockly } from "@/lib/store"
import { MOCK_USER } from "@/lib/types"

export default function SettingsPage() {
  const { settings, state, updateSettings, resetDemo } = useStockly()

  const [businessName, setBusinessName] = useState(settings.businessName)
  const [minStockInput, setMinStockInput] = useState(String(settings.defaultMinStock))
  const [errors, setErrors] = useState<{ businessName?: string; defaultMinStock?: string }>({})
  const [saved, setSaved] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)

  const dirty =
    businessName.trim() !== settings.businessName ||
    minStockInput.trim() !== String(settings.defaultMinStock)

  function handleSave() {
    const nextErrors: typeof errors = {}
    if (!businessName.trim()) nextErrors.businessName = "El nombre del negocio es obligatorio"
    else if (businessName.trim().length < 3) {
      nextErrors.businessName = "El nombre debe tener al menos 3 caracteres"
    }

    const parsedMin = parseDecimalInput(minStockInput)
    if (minStockInput.trim() === "") nextErrors.defaultMinStock = "Ingresa un stock mínimo por defecto"
    else if (parsedMin === null) nextErrors.defaultMinStock = "Ingresa un número válido"
    else if (parsedMin < 0) nextErrors.defaultMinStock = "El stock mínimo no puede ser negativo"
    else if (!Number.isInteger(parsedMin)) nextErrors.defaultMinStock = "El stock mínimo debe ser un número entero"

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      setSaved(false)
      toast.error("Revisa los campos marcados")
      return
    }

    updateSettings({
      businessName: businessName.trim(),
      defaultMinStock: parsedMin ?? settings.defaultMinStock,
    })
    setErrors({})
    setSaved(true)
    toast.success("Configuración guardada correctamente")
  }

  function handleReset() {
    resetDemo()
    setResetOpen(false)
    setBusinessName("Minimercado La Esquina")
    setMinStockInput("5")
    setErrors({})
    setSaved(false)
    toast.success("Datos de demostración restablecidos correctamente")
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Configuración"
        description="Ajusta los datos del negocio y administra la información de la demo."
      />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div className="flex flex-col gap-4">
          {saved ? (
            <Alert className="border-primary/30 bg-brand-soft text-foreground [&>svg]:text-primary">
              <CircleCheck aria-hidden />
              <AlertTitle className="text-primary">Configuración guardada</AlertTitle>
              <AlertDescription className="text-muted-foreground">
                Los cambios ya se aplican en todo el sistema y quedan guardados en este navegador.
              </AlertDescription>
            </Alert>
          ) : null}

          <Card className="gap-5 py-5 shadow-none">
            <CardHeader className="px-5">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Store className="size-4 text-primary" aria-hidden />
                Datos del negocio
              </CardTitle>
              <CardDescription className="text-xs">
                Se muestran en la barra lateral y en los encabezados de la aplicación.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 px-5">
              <Field data-invalid={Boolean(errors.businessName)}>
                <FieldLabel htmlFor="negocio-nombre">
                  Nombre del negocio <span className="text-danger">*</span>
                </FieldLabel>
                <Input
                  id="negocio-nombre"
                  value={businessName}
                  onChange={(event) => {
                    setBusinessName(event.target.value)
                    setSaved(false)
                    setErrors((previous) => ({ ...previous, businessName: undefined }))
                  }}
                  placeholder="Ej. Minimercado La Esquina"
                  maxLength={60}
                  autoComplete="off"
                  aria-invalid={Boolean(errors.businessName)}
                />
                {errors.businessName ? <FieldError>{errors.businessName}</FieldError> : null}
              </Field>

              <Field data-invalid={Boolean(errors.defaultMinStock)}>
                <FieldLabel htmlFor="negocio-minimo">
                  Stock mínimo por defecto <span className="text-danger">*</span>
                </FieldLabel>
                <Input
                  id="negocio-minimo"
                  type="number"
                  inputMode="numeric"
                  step="1"
                  min="0"
                  value={minStockInput}
                  onChange={(event) => {
                    setMinStockInput(event.target.value)
                    setSaved(false)
                    setErrors((previous) => ({ ...previous, defaultMinStock: undefined }))
                  }}
                  className="tabular-nums"
                  aria-invalid={Boolean(errors.defaultMinStock)}
                />
                {errors.defaultMinStock ? (
                  <FieldError>{errors.defaultMinStock}</FieldError>
                ) : (
                  <FieldDescription className="text-xs">
                    Se propone automáticamente al crear un producto nuevo. Puedes cambiarlo en cada producto.
                  </FieldDescription>
                )}
              </Field>

              <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground">
                  {dirty ? "Tienes cambios sin guardar." : "No hay cambios pendientes."}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!dirty}
                    onClick={() => {
                      setBusinessName(settings.businessName)
                      setMinStockInput(String(settings.defaultMinStock))
                      setErrors({})
                    }}
                  >
                    Descartar
                  </Button>
                  <Button type="button" onClick={handleSave}>
                    <Save data-icon="inline-start" aria-hidden />
                    Guardar cambios
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card className="gap-4 py-5 shadow-none">
            <CardHeader className="px-5">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <UserRound className="size-4 text-primary" aria-hidden />
                Cuenta de demostración
              </CardTitle>
              <CardDescription className="text-xs">
                Usuario simulado que firma las ventas registradas.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 px-5">
              <div className="flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-semibold text-primary ring-1 ring-primary/30">
                  {MOCK_USER.initials}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{MOCK_USER.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{MOCK_USER.role}</p>
                </div>
                <Badge variant="outline" className="ml-auto border-primary/30 bg-brand-soft text-primary">
                  Demo
                </Badge>
              </div>
              <Alert className="border-border bg-panel/50 text-foreground [&>svg]:text-info">
                <Info aria-hidden />
                <AlertTitle className="text-foreground">Sin backend</AlertTitle>
                <AlertDescription className="text-xs text-muted-foreground">
                  Esta demo guarda productos, ventas, clientes y abonos en el almacenamiento local de tu
                  navegador: los datos persisten al recargar la página.
                </AlertDescription>
              </Alert>
            </CardContent>
          </Card>

          <Card className="gap-4 border-danger/25 py-5 shadow-none">
            <CardHeader className="px-5">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <DatabaseBackup className="size-4 text-danger" aria-hidden />
                Datos de demostración
              </CardTitle>
              <CardDescription className="text-xs">
                Restablece el sistema a su estado inicial con los datos de ejemplo.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 px-5">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Se reemplazarán los {state.products.length} productos, {state.sales.length} ventas y{" "}
                {state.customers.length} clientes actuales por los datos originales de la demo:{" "}
                <span className="font-medium text-foreground">20 productos, 14 ventas y 4 clientes</span>.
                Esta acción no se puede deshacer.
              </p>
              <div>
                <Button
                  type="button"
                  variant="outline"
                  className="border-danger/40 text-danger hover:bg-danger-soft hover:text-danger"
                  onClick={() => setResetOpen(true)}
                >
                  <RotateCcw data-icon="inline-start" aria-hidden />
                  Restablecer datos de demostración
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="¿Restablecer los datos de demostración?"
        description="Se eliminarán todos los productos, ventas, clientes y abonos que hayas creado y se restaurarán los datos de ejemplo originales. Esta acción no se puede deshacer."
        confirmLabel="Sí, restablecer datos"
        destructive
        onConfirm={handleReset}
      />
    </div>
  )
}

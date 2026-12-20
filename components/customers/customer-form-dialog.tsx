"use client"

import { useEffect, useState, type FormEvent } from "react"
import { Plus, Save } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { parseMoneyInput } from "@/lib/format"
import { useStockly, type CustomerErrors } from "@/lib/store"
import type { Customer } from "@/lib/types"

interface CustomerFormDialogProps {
  open: boolean
  /** null = nuevo cliente · Customer = edición */
  customer: Customer | null
  onOpenChange: (open: boolean) => void
}

export function CustomerFormDialog({ open, customer, onOpenChange }: CustomerFormDialogProps) {
  const { createCustomer, updateCustomer } = useStockly()
  const isEdit = customer !== null

  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [limitInput, setLimitInput] = useState("")
  const [errors, setErrors] = useState<CustomerErrors>({})

  useEffect(() => {
    if (!open) return
    setName(customer?.name ?? "")
    setPhone(customer?.phone ?? "")
    setLimitInput(customer ? String(customer.creditLimit) : "")
    setErrors({})
  }, [open, customer])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const rawLimit = limitInput.trim()
    const parsedLimit = rawLimit === "" ? null : parseMoneyInput(rawLimit)
    const input = {
      name,
      phone,
      creditLimit: parsedLimit ?? Number.NaN,
    }

    const result =
      isEdit && customer ? updateCustomer(customer.id, input) : createCustomer(input)

    if (!result.ok) {
      const nextErrors: CustomerErrors = { ...result.errors }
      if (rawLimit === "") nextErrors.creditLimit = "Ingresa el cupo de crédito"
      else if (rawLimit.startsWith("-")) nextErrors.creditLimit = "El cupo de crédito no puede ser negativo"
      else if (parsedLimit === null) nextErrors.creditLimit = "Ingresa un cupo válido (ej. 80000)"
      else if (parsedLimit < 0) nextErrors.creditLimit = "El cupo de crédito no puede ser negativo"
      setErrors(nextErrors)
      toast.error("Revisa los campos marcados")
      return
    }

    onOpenChange(false)
    toast.success(
      isEdit
        ? `Cliente "${result.customer.name}" actualizado correctamente`
        : `Cliente "${result.customer.name}" registrado correctamente`
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) setErrors({})
      }}
    >
      <DialogContent className="w-[calc(100%-1.5rem)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar cliente" : "Nuevo cliente"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Actualiza los datos de contacto y el cupo de crédito del cliente."
              : "Registra un cliente para venderle a crédito con un cupo controlado."}
          </DialogDescription>
        </DialogHeader>

        <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Field data-invalid={Boolean(errors.name)}>
            <FieldLabel htmlFor="cliente-nombre">
              Nombre completo <span className="text-danger">*</span>
            </FieldLabel>
            <Input
              id="cliente-nombre"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                setErrors((previous) => ({ ...previous, name: undefined }))
              }}
              placeholder="Ej. María Fernanda López"
              maxLength={80}
              autoComplete="off"
              aria-invalid={Boolean(errors.name)}
            />
            {errors.name ? <FieldError>{errors.name}</FieldError> : null}
          </Field>

          <Field data-invalid={Boolean(errors.phone)}>
            <FieldLabel htmlFor="cliente-telefono">Teléfono</FieldLabel>
            <Input
              id="cliente-telefono"
              type="tel"
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value)
                setErrors((previous) => ({ ...previous, phone: undefined }))
              }}
              placeholder="Ej. +57 310 555 0142"
              inputMode="tel"
              maxLength={30}
              autoComplete="tel"
              aria-invalid={Boolean(errors.phone)}
            />
            {errors.phone ? (
              <FieldError>{errors.phone}</FieldError>
            ) : (
              <FieldDescription className="text-xs">
                Opcional. Acepta +, espacios, paréntesis y guiones (máximo 30 caracteres).
              </FieldDescription>
            )}
          </Field>

          <Field data-invalid={Boolean(errors.creditLimit)}>
            <FieldLabel htmlFor="cliente-cupo">
              Cupo de crédito <span className="text-danger">*</span>
            </FieldLabel>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                $
              </span>
              <Input
                id="cliente-cupo"
                value={limitInput}
                onChange={(event) => {
                  setLimitInput(event.target.value)
                  setErrors((previous) => ({ ...previous, creditLimit: undefined }))
                }}
                inputMode="decimal"
                placeholder="80000"
                className="pl-7 tabular-nums"
                autoComplete="off"
                aria-invalid={Boolean(errors.creditLimit)}
              />
            </div>
            {errors.creditLimit ? (
              <FieldError>{errors.creditLimit}</FieldError>
            ) : (
              <FieldDescription className="text-xs">
                Monto máximo que el cliente puede deber al mismo tiempo.
              </FieldDescription>
            )}
          </Field>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit">
              {isEdit ? (
                <Save data-icon="inline-start" aria-hidden />
              ) : (
                <Plus data-icon="inline-start" aria-hidden />
              )}
              {isEdit ? "Guardar cambios" : "Guardar cliente"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

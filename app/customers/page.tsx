"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import {
  BookOpen,
  CircleDollarSign,
  HandCoins,
  History,
  Plus,
  TriangleAlert,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { EmptyState, KpiCard, PageHeader } from "@/components/shared"
import { customerDebt, customerPayments } from "@/lib/domain"
import {
  formatCurrency,
  formatDateTime,
  parseMoneyInput,
  pluralize,
  roundMoney,
} from "@/lib/format"
import { useStockly, type CustomerErrors } from "@/lib/store"
import type { CashMethod, Customer } from "@/lib/types"

export default function CustomersPage() {
  const { customers, payments, state, debtTotal, createCustomer, registerPayment } = useStockly()

  const [newOpen, setNewOpen] = useState(false)
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [limitInput, setLimitInput] = useState("")
  const [newErrors, setNewErrors] = useState<CustomerErrors>({})

  const [payingCustomer, setPayingCustomer] = useState<Customer | null>(null)
  const [payAmount, setPayAmount] = useState("")
  const [payMethod, setPayMethod] = useState<CashMethod>("Efectivo")
  const [payNote, setPayNote] = useState("")
  const [payError, setPayError] = useState<string | null>(null)
  const [payAttempted, setPayAttempted] = useState(false)

  const rows = useMemo(() => {
    return customers
      .map((customer) => {
        const debt = customerDebt(state, customer.id)
        return {
          customer,
          debt,
          available: roundMoney(Math.max(0, customer.creditLimit - debt)),
          usage: customer.creditLimit > 0 ? Math.min(100, Math.round((debt / customer.creditLimit) * 100)) : debt > 0 ? 100 : 0,
        }
      })
      .sort((a, b) => b.debt - a.debt || a.customer.name.localeCompare(b.customer.name, "es"))
  }, [customers, state])

  const customersWithDebt = rows.filter((row) => row.debt > 0).length
  const totalCreditLimit = useMemo(
    () => roundMoney(customers.reduce((sum, customer) => sum + customer.creditLimit, 0)),
    [customers]
  )
  const totalAvailable = roundMoney(Math.max(0, totalCreditLimit - debtTotal))

  const recentPayments = useMemo(() => {
    return [...payments]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 6)
      .map((payment) => ({
        payment,
        customer: customers.find((customer) => customer.id === payment.customerId) ?? null,
      }))
  }, [payments, customers])

  const payingDebt = payingCustomer ? customerDebt(state, payingCustomer.id) : 0
  const payingHistory = payingCustomer ? customerPayments(state, payingCustomer.id).slice(0, 3) : []

  /* ── Nuevo cliente ────────────────────────────────────────── */

  function openNewCustomer() {
    setName("")
    setPhone("")
    setLimitInput("")
    setNewErrors({})
    setNewOpen(true)
  }

  function submitNewCustomer() {
    const rawLimit = limitInput.trim()
    const parsedLimit = rawLimit === "" ? null : parseMoneyInput(rawLimit)
    const result = createCustomer({
      name,
      phone,
      creditLimit: parsedLimit ?? Number.NaN,
    })
    if (!result.ok) {
      const errors: CustomerErrors = { ...result.errors }
      if (rawLimit === "") errors.creditLimit = "Ingresa el cupo de crédito"
      else if (rawLimit.startsWith("-")) errors.creditLimit = "El cupo de crédito no puede ser negativo"
      else if (parsedLimit === null) errors.creditLimit = "Ingresa un cupo válido (ej. 80000)"
      else if (parsedLimit < 0) errors.creditLimit = "El cupo de crédito no puede ser negativo"
      setNewErrors(errors)
      toast.error("Revisa los campos marcados")
      return
    }
    setNewOpen(false)
    toast.success(`Cliente "${result.customer.name}" registrado correctamente`)
  }

  /* ── Registrar abono ──────────────────────────────────────── */

  function openPayment(customer: Customer) {
    setPayingCustomer(customer)
    setPayAmount("")
    setPayMethod("Efectivo")
    setPayNote("")
    setPayError(null)
    setPayAttempted(false)
  }

  const payParsed = payAmount.trim() === "" ? null : parseMoneyInput(payAmount)
  const payFieldError =
    !payAttempted && payAmount.trim() === ""
      ? null
      : payAmount.trim() === ""
        ? "Ingresa el monto del abono"
        : payParsed === null
          ? "Ingresa un monto válido (ej. 15000 o 15.000,50)"
          : payParsed <= 0
            ? "El monto del abono debe ser mayor a 0"
            : payingCustomer && payParsed > payingDebt
              ? `El abono no puede superar la deuda actual (${formatCurrency(payingDebt)})`
              : null

  function submitPayment() {
    if (!payingCustomer) return
    setPayAttempted(true)
    if (payFieldError) return
    setPayError(null)
    const result = registerPayment({
      customerId: payingCustomer.id,
      amount: payParsed ?? 0,
      method: payMethod,
      note: payNote,
    })
    if (!result.ok) {
      setPayError(result.error)
      return
    }
    toast.success(
      `Abono de ${formatCurrency(payParsed ?? 0)} registrado para ${payingCustomer.name}`
    )
    setPayingCustomer(null)
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Fiados"
        description="Controla las ventas a crédito, los cupos y los abonos de tus clientes."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/sales">Ver historial de ventas</Link>
            </Button>
            <Button type="button" onClick={openNewCustomer}>
              <UserPlus data-icon="inline-start" aria-hidden />
              Nuevo cliente
            </Button>
          </>
        }
      />

      <section aria-label="Resumen de cartera" className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        <KpiCard
          label="Deuda total"
          value={formatCurrency(debtTotal)}
          hint={pluralize(customersWithDebt, "cliente con saldo pendiente", "clientes con saldo pendiente")}
          icon={Wallet}
          tone="warning"
        />
        <KpiCard
          label="Cupo disponible"
          value={formatCurrency(totalAvailable)}
          hint={`Cupo otorgado: ${formatCurrency(totalCreditLimit)}`}
          icon={HandCoins}
          tone="primary"
        />
        <KpiCard
          label="Clientes"
          value={String(customers.length)}
          hint={`${customersWithDebt} con fiado activo · ${customers.length - customersWithDebt} al día`}
          icon={Users}
          tone="neutral"
        />
      </section>

      <Card className="gap-4 py-4 shadow-none">
        <CardHeader className="px-4">
          <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Cartera de clientes
          </CardTitle>
          <CardDescription className="text-xs">
            La deuda se calcula con las ventas fiadas y mixtas menos los abonos registrados.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-4">
          {customers.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="Aún no tienes clientes"
              description="Registra un cliente para poder venderle a crédito (fiado) desde el punto de venta."
              action={
                <Button type="button" onClick={openNewCustomer}>
                  <UserPlus data-icon="inline-start" aria-hidden />
                  Nuevo cliente
                </Button>
              }
            />
          ) : (
            <div className="scrollbar-thin overflow-x-auto rounded-lg border border-border">
              <Table className="min-w-[900px]">
                <TableHeader>
                  <TableRow className="bg-panel/60 hover:bg-panel/60">
                    <TableHead className="min-w-[220px] pl-4 text-xs text-muted-foreground">Cliente</TableHead>
                    <TableHead className="text-right text-xs text-muted-foreground">Cupo</TableHead>
                    <TableHead className="min-w-[170px] text-right text-xs text-muted-foreground">
                      Deuda actual
                    </TableHead>
                    <TableHead className="text-right text-xs text-muted-foreground">Disponible</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Estado</TableHead>
                    <TableHead className="pr-4 text-right text-xs text-muted-foreground">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map(({ customer, debt, available, usage }) => (
                    <TableRow key={customer.id}>
                      <TableCell className="py-2.5 pl-4">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-sm font-medium text-foreground">{customer.name}</span>
                          <span className="text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">
                            {customer.phone || "Sin teléfono"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                        {formatCurrency(customer.creditLimit)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-col items-end gap-1">
                          <span
                            className={cn(
                              "text-sm font-semibold whitespace-nowrap tabular-nums",
                              debt > 0 ? "text-warning" : "text-muted-foreground"
                            )}
                          >
                            {formatCurrency(debt)}
                          </span>
                          <span className="h-1 w-24 overflow-hidden rounded-full bg-panel-2" aria-hidden>
                            <span
                              className={cn(
                                "block h-full rounded-full",
                                usage >= 100 ? "bg-danger" : usage > 70 ? "bg-warning" : "bg-primary"
                              )}
                              style={{ width: `${usage}%` }}
                            />
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right text-xs font-medium whitespace-nowrap text-foreground tabular-nums">
                        {formatCurrency(available)}
                      </TableCell>
                      <TableCell>
                        {debt > 0 ? (
                          <Badge
                            variant="outline"
                            className="border-warning/30 bg-warning-soft text-warning"
                          >
                            {usage >= 100 ? "Cupo agotado" : "Con saldo"}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="border-primary/30 bg-brand-soft text-primary">
                            Al día
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="py-2.5 pr-4">
                        <div className="flex justify-end whitespace-nowrap">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => openPayment(customer)}
                            disabled={debt <= 0}
                          >
                            <CircleDollarSign data-icon="inline-start" aria-hidden />
                            Registrar abono
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="gap-4 py-4 shadow-none">
        <CardHeader className="px-4">
          <CardTitle className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            <History className="size-3.5" aria-hidden />
            Últimos abonos
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4">
          {recentPayments.length === 0 ? (
            <EmptyState
              icon={CircleDollarSign}
              title="Sin abonos registrados"
              description="Cuando un cliente pague su fiado, el abono aparecerá aquí y reducirá su deuda."
              className="py-8 md:py-10"
            />
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {recentPayments.map(({ payment, customer }) => (
                <li key={payment.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      {customer?.name ?? "Cliente eliminado"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {formatDateTime(payment.date)} · {payment.method} · {payment.note}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold whitespace-nowrap text-primary tabular-nums">
                    − {formatCurrency(payment.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Dialog: nuevo cliente */}
      <Dialog
        open={newOpen}
        onOpenChange={(open) => {
          setNewOpen(open)
          if (!open) setNewErrors({})
        }}
      >
        <DialogContent className="w-[calc(100%-1.5rem)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Nuevo cliente</DialogTitle>
            <DialogDescription>
              Registra un cliente para venderle a crédito con un cupo controlado.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <Field data-invalid={Boolean(newErrors.name)}>
              <FieldLabel htmlFor="cliente-nombre">
                Nombre completo <span className="text-danger">*</span>
              </FieldLabel>
              <Input
                id="cliente-nombre"
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  setNewErrors((previous) => ({ ...previous, name: undefined }))
                }}
                placeholder="Ej. María Fernanda López"
                maxLength={80}
                autoComplete="off"
                aria-invalid={Boolean(newErrors.name)}
              />
              {newErrors.name ? <FieldError>{newErrors.name}</FieldError> : null}
            </Field>

            <Field data-invalid={Boolean(newErrors.phone)}>
              <FieldLabel htmlFor="cliente-telefono">Teléfono</FieldLabel>
              <Input
                id="cliente-telefono"
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value)
                  setNewErrors((previous) => ({ ...previous, phone: undefined }))
                }}
                placeholder="Ej. 310 555 0142"
                inputMode="tel"
                maxLength={20}
                autoComplete="off"
                aria-invalid={Boolean(newErrors.phone)}
              />
              {newErrors.phone ? (
                <FieldError>{newErrors.phone}</FieldError>
              ) : (
                <FieldDescription className="text-xs">Opcional, pero útil para recordar pagos.</FieldDescription>
              )}
            </Field>

            <Field data-invalid={Boolean(newErrors.creditLimit)}>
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
                    setNewErrors((previous) => ({ ...previous, creditLimit: undefined }))
                  }}
                  inputMode="decimal"
                  placeholder="80000"
                  className="pl-7 tabular-nums"
                  autoComplete="off"
                  aria-invalid={Boolean(newErrors.creditLimit)}
                />
              </div>
              {newErrors.creditLimit ? (
                <FieldError>{newErrors.creditLimit}</FieldError>
              ) : (
                <FieldDescription className="text-xs">
                  Monto máximo que el cliente puede deber al mismo tiempo.
                </FieldDescription>
              )}
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setNewOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={submitNewCustomer}>
              <Plus data-icon="inline-start" aria-hidden />
              Guardar cliente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: registrar abono */}
      <Dialog
        open={payingCustomer !== null}
        onOpenChange={(open) => {
          if (!open) setPayingCustomer(null)
        }}
      >
        <DialogContent className="w-[calc(100%-1.5rem)] sm:max-w-md">
          {payingCustomer ? (
            <>
              <DialogHeader>
                <DialogTitle>Registrar abono</DialogTitle>
                <DialogDescription>
                  {payingCustomer.name} · Deuda actual{" "}
                  <span className="font-medium text-warning tabular-nums">{formatCurrency(payingDebt)}</span>
                </DialogDescription>
              </DialogHeader>

              <div className="flex flex-col gap-4">
                {payError ? (
                  <Alert variant="destructive" className="border-destructive/40 bg-danger-soft">
                    <TriangleAlert aria-hidden />
                    <AlertTitle>No se pudo registrar el abono</AlertTitle>
                    <AlertDescription>{payError}</AlertDescription>
                  </Alert>
                ) : null}

                <Field data-invalid={Boolean(payFieldError)}>
                  <FieldLabel htmlFor="abono-monto">
                    Monto del abono <span className="text-danger">*</span>
                  </FieldLabel>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                      $
                    </span>
                    <Input
                      id="abono-monto"
                      value={payAmount}
                      onChange={(event) => {
                        setPayAmount(event.target.value)
                        setPayError(null)
                      }}
                      inputMode="decimal"
                      placeholder={String(Math.min(Math.round(payingDebt), 50000))}
                      className="pl-7 tabular-nums"
                      autoComplete="off"
                      aria-invalid={Boolean(payFieldError)}
                    />
                  </div>
                  {payFieldError ? (
                    <FieldError>{payFieldError}</FieldError>
                  ) : (
                    <FieldDescription className="text-xs">
                      Máximo {formatCurrency(payingDebt)} para saldar la deuda.
                    </FieldDescription>
                  )}
                </Field>

                <Field>
                  <FieldLabel id="abono-metodo-label">Método del abono</FieldLabel>
                  <ToggleGroup
                    type="single"
                    value={payMethod}
                    onValueChange={(value) => {
                      if (value === "Efectivo" || value === "Transferencia") {
                        setPayMethod(value)
                        setPayError(null)
                      }
                    }}
                    variant="outline"
                    aria-labelledby="abono-metodo-label"
                    className="grid w-full grid-cols-2"
                  >
                    <ToggleGroupItem
                      value="Efectivo"
                      className="data-[state=on]:border-primary/40 data-[state=on]:bg-brand-soft data-[state=on]:text-primary"
                    >
                      Efectivo
                    </ToggleGroupItem>
                    <ToggleGroupItem
                      value="Transferencia"
                      className="data-[state=on]:border-primary/40 data-[state=on]:bg-brand-soft data-[state=on]:text-primary"
                    >
                      Transferencia
                    </ToggleGroupItem>
                  </ToggleGroup>
                </Field>

                <Field>
                  <FieldLabel htmlFor="abono-nota">Nota (opcional)</FieldLabel>
                  <Input
                    id="abono-nota"
                    value={payNote}
                    onChange={(event) => setPayNote(event.target.value)}
                    placeholder="Ej. Abono parcial"
                    maxLength={120}
                    autoComplete="off"
                  />
                </Field>

                <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-panel/50 p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Deuda después del abono</span>
                    <span className="font-semibold text-foreground tabular-nums">
                      {formatCurrency(
                        Math.max(
                          0,
                          payingDebt - (payParsed !== null && payParsed > 0 && payParsed <= payingDebt ? payParsed : 0)
                        )
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Cupo disponible después</span>
                    <span className="text-foreground tabular-nums">
                      {formatCurrency(
                        roundMoney(
                          Math.max(
                            0,
                            payingCustomer.creditLimit -
                              Math.max(
                                0,
                                payingDebt -
                                  (payParsed !== null && payParsed > 0 && payParsed <= payingDebt
                                    ? payParsed
                                    : 0)
                              )
                          )
                        )
                      )}
                    </span>
                  </div>
                </div>

                {payingHistory.length > 0 ? (
                  <div className="flex flex-col gap-1">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Abonos recientes
                    </p>
                    <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
                      {payingHistory.map((payment) => (
                        <li key={payment.id} className="flex items-center justify-between gap-2">
                          <span className="tabular-nums">{formatDateTime(payment.date)}</span>
                          <span className="tabular-nums">{formatCurrency(payment.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setPayingCustomer(null)}>
                  Cancelar
                </Button>
                <Button type="button" onClick={submitPayment}>
                  <HandCoins data-icon="inline-start" aria-hidden />
                  Registrar abono
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}

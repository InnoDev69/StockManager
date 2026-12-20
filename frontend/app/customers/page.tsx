"use client";

import { useMemo, useState } from "react";
import {
  CircleDollarSignIcon,
  HandCoinsIcon,
  PlusIcon,
  SearchIcon,
  SearchXIcon,
  TriangleAlertIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  createCustomer,
  getApiErrorMessage,
  registerCustomerPayment,
} from "@/lib/api";
import {
  formatCurrency,
  parseAmountInput,
  parsePriceInput,
} from "@/lib/format";
import { useCustomers } from "@/lib/hooks";
import type { Customer } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function CustomersPage() {
  const { data, isLoading, error } = useCustomers();
  const customers = useMemo(() => data?.data ?? [], [data]);

  const [search, setSearch] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [paymentCustomer, setPaymentCustomer] = useState<Customer | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [creditLimit, setCreditLimit] = useState("");
  const [customerErrors, setCustomerErrors] = useState<{
    name?: string;
    creditLimit?: string;
  }>({});
  const [creating, setCreating] = useState(false);

  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return customers;
    return customers.filter(
      (customer) =>
        customer.name.toLowerCase().includes(query) ||
        (customer.phone ?? "").toLowerCase().includes(query),
    );
  }, [customers, search]);

  const totalDebt = customers.reduce((acc, customer) => acc + customer.balance, 0);
  const withDebt = customers.filter((customer) => customer.balance > 0).length;

  function openNewCustomer() {
    setName("");
    setPhone("");
    setCreditLimit("");
    setCustomerErrors({});
    setNewOpen(true);
  }

  async function handleCreateCustomer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors: { name?: string; creditLimit?: string } = {};
    const trimmedName = name.trim();
    if (!trimmedName) errors.name = "Ingresá el nombre del cliente.";

    let creditLimitValue: number | null = null;
    if (creditLimit.trim() !== "") {
      const parsed = parsePriceInput(creditLimit);
      if (!parsed.ok) {
        errors.creditLimit =
          parsed.message === "El precio no puede ser negativo"
            ? "El límite de crédito no puede ser negativo."
            : "Ingresá un límite de crédito válido.";
      } else {
        creditLimitValue = parsed.value;
      }
    }

    setCustomerErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setCreating(true);
    try {
      await createCustomer({
        name: trimmedName,
        phone: phone.trim() || null,
        credit_limit: creditLimitValue,
      });
      toast.success("Cliente creado correctamente");
      setNewOpen(false);
    } catch (caught) {
      const message = getApiErrorMessage(caught);
      setCustomerErrors({ name: message });
      toast.error(message);
    } finally {
      setCreating(false);
    }
  }

  function openPayment(customer: Customer) {
    setPaymentCustomer(customer);
    setPaymentAmount("");
    setPaymentError(null);
  }

  async function handlePayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentCustomer || paying) return;
    const parsed = parseAmountInput(paymentAmount, "El monto");
    if (!parsed.ok) {
      setPaymentError(parsed.message);
      return;
    }
    if (parsed.value <= 0) {
      setPaymentError("El monto debe ser mayor a 0.");
      return;
    }
    if (parsed.value > paymentCustomer.balance + 0.001) {
      setPaymentError(
        `El monto no puede superar la deuda pendiente (${formatCurrency(paymentCustomer.balance)}).`,
      );
      return;
    }
    setPaying(true);
    setPaymentError(null);
    try {
      await registerCustomerPayment(paymentCustomer.id, parsed.value);
      toast.success("Pago registrado correctamente");
      setPaymentCustomer(null);
    } catch (caught) {
      const message = getApiErrorMessage(caught);
      setPaymentError(message);
      toast.error(message);
    } finally {
      setPaying(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageHeader
        title="Fiados"
        description="Clientes con cuenta corriente: saldos pendientes, límites de crédito y registro de pagos."
        actions={
          <Button
            type="button"
            size="lg"
            className="h-9 gap-2 px-3"
            onClick={openNewCustomer}
          >
            <PlusIcon data-icon="inline-start" />
            Nuevo cliente
          </Button>
        }
      />

      {error ? (
        <Alert variant="destructive" className="border-danger/30 bg-danger/10">
          <TriangleAlertIcon />
          <AlertTitle>No se pudieron cargar los clientes</AlertTitle>
          <AlertDescription>{getApiErrorMessage(error)}</AlertDescription>
        </Alert>
      ) : null}

      <section
        aria-label="Resumen de fiados"
        className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        <StatCard
          label="Deuda total"
          value={
            isLoading ? (
              <Skeleton className="h-8 w-36" />
            ) : (
              formatCurrency(totalDebt)
            )
          }
          hint="Suma de todos los saldos pendientes."
          icon={WalletIcon}
          tone="warning"
        />
        <StatCard
          label="Clientes con saldo"
          value={
            isLoading ? <Skeleton className="h-8 w-16" /> : withDebt
          }
          hint={`De ${customers.length} ${customers.length === 1 ? "cliente activo" : "clientes activos"}.`}
          icon={HandCoinsIcon}
          tone="accent"
        />
        <StatCard
          label="Clientes activos"
          value={
            isLoading ? <Skeleton className="h-8 w-16" /> : customers.length
          }
          hint="Habilitados para compras fiadas."
          icon={UsersIcon}
          tone="success"
        />
      </section>

      <Card className="min-w-0 border border-border bg-card p-3 ring-0 sm:p-4">
        <div className="relative min-w-0">
          <SearchIcon
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar cliente por nombre o teléfono…"
            aria-label="Buscar clientes"
            className="h-9 border-line-strong bg-glass pl-9"
          />
        </div>
      </Card>

      <Card className="min-w-0 gap-0 overflow-hidden border border-border bg-card py-0 ring-0">
        {isLoading ? (
          <div className="flex flex-col gap-3 p-4 sm:p-5">
            {[0, 1, 2].map((index) => (
              <div key={index} className="flex items-center gap-4">
                <Skeleton className="h-5 w-44" />
                <Skeleton className="h-5 w-28" />
                <Skeleton className="ml-auto h-8 w-32" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <Empty className="border border-dashed border-line-strong py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {search.trim() ? <SearchXIcon /> : <HandCoinsIcon />}
              </EmptyMedia>
              <EmptyTitle>
                {search.trim()
                  ? "No se encontraron clientes"
                  : "Todavía no hay clientes"}
              </EmptyTitle>
              <EmptyDescription>
                {search.trim()
                  ? "Probá con otro nombre o teléfono."
                  : "Agregá tu primer cliente para registrar ventas fiadas o mixtas."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[760px]">
              <TableHeader className="bg-panel">
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="min-w-[200px] py-2.5 pl-4 text-muted-foreground sm:pl-5">
                    Cliente
                  </TableHead>
                  <TableHead className="py-2.5 text-muted-foreground">
                    Límite de crédito
                  </TableHead>
                  <TableHead className="py-2.5 text-muted-foreground">
                    Saldo pendiente
                  </TableHead>
                  <TableHead className="py-2.5 text-muted-foreground">
                    Estado
                  </TableHead>
                  <TableHead className="py-2.5 pr-4 text-right text-muted-foreground sm:pr-5">
                    Acciones
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((customer) => (
                  <TableRow key={customer.id} className="border-border hover:bg-glass">
                    <TableCell className="py-3 pl-4 align-middle sm:pl-5">
                      <p className="text-sm font-medium text-foreground">
                        {customer.name}
                      </p>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {customer.phone ?? "Sin teléfono"}
                      </p>
                    </TableCell>
                    <TableCell className="py-3 align-middle text-sm text-muted-foreground tabular-nums whitespace-nowrap">
                      {customer.credit_limit == null
                        ? "Sin límite"
                        : formatCurrency(customer.credit_limit)}
                    </TableCell>
                    <TableCell className="py-3 align-middle">
                      <span
                        className={cn(
                          "text-sm font-semibold tabular-nums whitespace-nowrap",
                          customer.balance > 0
                            ? "text-warning"
                            : "text-foreground",
                        )}
                      >
                        {formatCurrency(customer.balance)}
                      </span>
                    </TableCell>
                    <TableCell className="py-3 align-middle">
                      <span className="inline-flex items-center gap-1.5 text-sm text-success">
                        <CircleDollarSignIcon className="size-4" aria-hidden />
                        {customer.status === 1 ? "Activo" : "Inactivo"}
                      </span>
                    </TableCell>
                    <TableCell className="py-3 pr-4 text-right align-middle whitespace-nowrap sm:pr-5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1.5 border-line-strong bg-glass whitespace-nowrap"
                        onClick={() => openPayment(customer)}
                        disabled={customer.balance <= 0}
                      >
                        Registrar pago
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      <Dialog open={newOpen} onOpenChange={(open) => !creating && setNewOpen(open)}>
        <DialogContent
          showCloseButton={false}
          className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden border border-line-strong bg-card p-0 text-card-foreground sm:max-w-md"
        >
          <DialogHeader className="shrink-0 border-b border-border px-4 py-3.5 sm:px-5">
            <DialogTitle className="text-base font-semibold text-foreground">
              Nuevo cliente
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              Agregá un cliente para ventas fiadas o mixtas.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateCustomer} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
              <div className="flex flex-col gap-4">
                <Field data-invalid={customerErrors.name ? true : undefined}>
                  <FieldLabel htmlFor="customer-name">
                    Nombre{" "}
                    <span className="text-danger" aria-hidden>
                      *
                    </span>
                  </FieldLabel>
                  <Input
                    id="customer-name"
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                      setCustomerErrors((prev) => ({ ...prev, name: undefined }));
                    }}
                    placeholder="Ej.: María Fernández"
                    autoComplete="off"
                    aria-invalid={customerErrors.name ? true : undefined}
                    className="h-9 border-line-strong bg-glass"
                  />
                  {customerErrors.name ? (
                    <FieldError>{customerErrors.name}</FieldError>
                  ) : null}
                </Field>
                <Field>
                  <FieldLabel htmlFor="customer-phone">
                    Teléfono{" "}
                    <span className="font-normal text-muted-foreground">
                      (opcional)
                    </span>
                  </FieldLabel>
                  <Input
                    id="customer-phone"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="Ej.: 11 5555-1234"
                    autoComplete="off"
                    className="h-9 border-line-strong bg-glass"
                  />
                </Field>
                <Field data-invalid={customerErrors.creditLimit ? true : undefined}>
                  <FieldLabel htmlFor="customer-limit">
                    Límite de crédito{" "}
                    <span className="font-normal text-muted-foreground">
                      (opcional)
                    </span>
                  </FieldLabel>
                  <div className="relative">
                    <span
                      className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
                      aria-hidden
                    >
                      $
                    </span>
                    <Input
                      id="customer-limit"
                      value={creditLimit}
                      onChange={(event) => {
                        setCreditLimit(event.target.value);
                        setCustomerErrors((prev) => ({
                          ...prev,
                          creditLimit: undefined,
                        }));
                      }}
                      inputMode="decimal"
                      placeholder="Sin límite"
                      autoComplete="off"
                      aria-invalid={customerErrors.creditLimit ? true : undefined}
                      className="h-9 border-line-strong bg-glass pl-7 tabular-nums"
                    />
                  </div>
                  {customerErrors.creditLimit ? (
                    <FieldError>{customerErrors.creditLimit}</FieldError>
                  ) : (
                    <FieldDescription>
                      Dejalo vacío para clientes sin límite de crédito.
                    </FieldDescription>
                  )}
                </Field>
              </div>
            </div>
            <DialogFooter className="mx-0 mb-0 shrink-0 gap-2 rounded-b-xl border-t border-border bg-card px-4 py-3 sm:justify-end sm:px-5">
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="h-10 border-line-strong bg-glass sm:min-w-28"
                onClick={() => setNewOpen(false)}
                disabled={creating}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="lg"
                className="h-10 sm:min-w-36"
                disabled={creating}
              >
                {creating ? "Creando…" : "Crear cliente"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={paymentCustomer !== null}
        onOpenChange={(open) => {
          if (!open && !paying) setPaymentCustomer(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden border border-line-strong bg-card p-0 text-card-foreground sm:max-w-md"
        >
          <DialogHeader className="shrink-0 border-b border-border px-4 py-3.5 sm:px-5">
            <DialogTitle className="text-base font-semibold text-foreground">
              Registrar pago
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {paymentCustomer
                ? `${paymentCustomer.name} · Saldo pendiente: ${formatCurrency(paymentCustomer.balance)}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePayment} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
              <div className="flex flex-col gap-4">
                {paymentError ? (
                  <Alert variant="destructive" className="border-danger/30 bg-danger/10">
                    <TriangleAlertIcon />
                    <AlertTitle>No se pudo registrar el pago</AlertTitle>
                    <AlertDescription>{paymentError}</AlertDescription>
                  </Alert>
                ) : null}
                <Field data-invalid={paymentError ? true : undefined}>
                  <FieldLabel htmlFor="payment-amount">
                    Monto a abonar{" "}
                    <span className="text-danger" aria-hidden>
                      *
                    </span>
                  </FieldLabel>
                  <div className="relative">
                    <span
                      className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
                      aria-hidden
                    >
                      $
                    </span>
                    <Input
                      id="payment-amount"
                      value={paymentAmount}
                      onChange={(event) => {
                        setPaymentAmount(event.target.value);
                        setPaymentError(null);
                      }}
                      inputMode="decimal"
                      placeholder="0,00"
                      autoComplete="off"
                      aria-invalid={paymentError ? true : undefined}
                      className="h-9 border-line-strong bg-glass pl-7 tabular-nums"
                    />
                  </div>
                  <FieldDescription>
                    Podés usar coma o punto. El monto no puede superar la deuda
                    pendiente.
                  </FieldDescription>
                </Field>
              </div>
            </div>
            <DialogFooter className="mx-0 mb-0 shrink-0 gap-2 rounded-b-xl border-t border-border bg-card px-4 py-3 sm:justify-end sm:px-5">
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="h-10 border-line-strong bg-glass sm:min-w-28"
                onClick={() => setPaymentCustomer(null)}
                disabled={paying}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="lg"
                className="h-10 sm:min-w-36"
                disabled={paying}
              >
                {paying ? "Registrando…" : "Registrar pago"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

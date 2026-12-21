"use client";

import { useMemo, useState } from "react";
import {
  CircleDollarSignIcon,
  HandCoinsIcon,
  HistoryIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SearchXIcon,
  TriangleAlertIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";
import { CustomerFormDialog } from "@/components/customers/customer-form-dialog";
import { CustomerHistoryDialog } from "@/components/customers/customer-history-dialog";
import { CustomerPaymentDialog } from "@/components/customers/customer-payment-dialog";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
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
import { getApiErrorMessage } from "@/lib/api";
import { formatCurrency, round2 } from "@/lib/format";
import { useCustomers } from "@/lib/hooks";
import type { Customer } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function CustomersPage() {
  const { data, isLoading, error } = useCustomers();
  const customers = useMemo(() => data?.data ?? [], [data]);

  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [historyCustomerId, setHistoryCustomerId] = useState<number | null>(null);
  const [paymentCustomerId, setPaymentCustomerId] = useState<number | null>(null);

  const historyCustomer =
    customers.find((customer) => customer.id === historyCustomerId) ?? null;
  const paymentCustomer =
    customers.find((customer) => customer.id === paymentCustomerId) ?? null;

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return customers;
    return customers.filter(
      (customer) =>
        customer.name.toLowerCase().includes(query) ||
        (customer.phone ?? "").toLowerCase().includes(query),
    );
  }, [customers, search]);

  const totalDebt = round2(
    customers.reduce((acc, customer) => acc + customer.balance, 0),
  );
  const withDebt = customers.filter((customer) => customer.balance > 0).length;

  function openNewCustomer() {
    setEditingCustomer(null);
    setFormOpen(true);
  }

  function openEditCustomer(customer: Customer) {
    setEditingCustomer(customer);
    setFormOpen(true);
  }

  function openPayment(customer: Customer) {
    setPaymentCustomerId(customer.id);
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageHeader
        title="Fiados"
        description="Clientes con cuenta corriente: saldos pendientes, límites de crédito e historial de compras y pagos."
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
          className="min-w-0"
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
          valueClassName="text-[clamp(1.05rem,3.2vw,1.95rem)] whitespace-normal break-words"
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
                <Skeleton className="ml-auto h-8 w-44" />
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
            <Table className="min-w-[860px]">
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
                    <TableCell className="min-w-[200px] py-3 pl-4 align-middle sm:pl-5">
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
                      <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="text-muted-foreground hover:text-foreground"
                          onClick={() => openEditCustomer(customer)}
                          aria-label={`Editar cliente ${customer.name}`}
                          title="Editar cliente"
                        >
                          <PencilIcon />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 gap-1.5 border-line-strong bg-glass whitespace-nowrap"
                          onClick={() => setHistoryCustomerId(customer.id)}
                        >
                          <HistoryIcon data-icon="inline-start" />
                          Historial
                        </Button>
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
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      <CustomerFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        customer={editingCustomer}
      />

      <CustomerHistoryDialog
        open={historyCustomer !== null}
        onOpenChange={(open) => {
          if (!open) setHistoryCustomerId(null);
        }}
        customer={historyCustomer}
        onEdit={(customer) => {
          setHistoryCustomerId(null);
          openEditCustomer(customer);
        }}
        onRegisterPayment={(customer) => {
          setHistoryCustomerId(null);
          openPayment(customer);
        }}
      />

      <CustomerPaymentDialog
        open={paymentCustomer !== null}
        onOpenChange={(open) => {
          if (!open) setPaymentCustomerId(null);
        }}
        customer={paymentCustomer}
      />
    </div>
  );
}

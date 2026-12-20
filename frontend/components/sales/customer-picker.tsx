"use client";

import { useMemo, useState } from "react";
import { CheckIcon, SearchIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/format";
import type { Customer } from "@/lib/types";
import { cn } from "@/lib/utils";

interface CustomerPickerProps {
  customers: Customer[];
  value: number | null;
  onChange: (customerId: number) => void;
  invalid?: boolean;
}

export function CustomerPicker({
  customers,
  value,
  onChange,
  invalid = false,
}: CustomerPickerProps) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return customers;
    return customers.filter(
      (customer) =>
        customer.name.toLowerCase().includes(query) ||
        (customer.phone ?? "").toLowerCase().includes(query),
    );
  }, [customers, search]);

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="relative">
        <SearchIcon
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar cliente por nombre…"
          aria-label="Buscar cliente"
          autoComplete="off"
          className="h-9 border-line-strong bg-glass pl-9"
        />
      </div>

      {customers.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong px-3 py-3 text-sm text-muted-foreground">
          No hay clientes cargados. Podés agregarlos desde la sección Fiados.
        </p>
      ) : filtered.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong px-3 py-3 text-sm text-muted-foreground">
          No se encontraron clientes con ese nombre.
        </p>
      ) : (
        <ul
          role="listbox"
          aria-label="Clientes disponibles"
          className={cn(
            "max-h-40 divide-y divide-border overflow-y-auto rounded-lg border bg-glass",
            invalid ? "border-danger" : "border-input",
          )}
        >
          {filtered.map((customer) => {
            const selected = customer.id === value;
            return (
              <li key={customer.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => onChange(customer.id)}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm outline-none transition-colors hover:bg-hover focus-visible:bg-hover",
                    selected && "bg-primary/15",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block font-medium text-foreground">
                      {customer.name}
                    </span>
                    <span className="mt-0.5 block text-muted-foreground">
                      Deuda:{" "}
                      <span className="tabular-nums">
                        {formatCurrency(customer.balance)}
                      </span>{" "}
                      · Límite:{" "}
                      {customer.credit_limit == null ? (
                        "Sin límite"
                      ) : (
                        <span className="tabular-nums">
                          {formatCurrency(customer.credit_limit)}
                        </span>
                      )}
                    </span>
                  </span>
                  {selected ? (
                    <CheckIcon className="size-4 shrink-0 text-brand" aria-hidden />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import {
  BarcodeIcon,
  PencilIcon,
  RefreshCwIcon,
  SearchIcon,
  SearchXIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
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
import { UnitBadge } from "@/components/shared/status-badges";
import { getApiErrorMessage, updateProductBarcode } from "@/lib/api";
import { nextGeneratedBarcode } from "@/lib/barcode";
import { useProducts } from "@/lib/hooks";
import type { Product } from "@/lib/types";

interface BarcodeEditContentProps {
  product: Product;
  products: Product[];
  onClose: () => void;
}

function BarcodeEditContent({
  product,
  products,
  onClose,
}: BarcodeEditContentProps) {
  const [barcodeValue, setBarcodeValue] = useState(product.barcode);
  const [barcodeError, setBarcodeError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const nextCode = useMemo(
    () =>
      nextGeneratedBarcode([
        ...products.map((item) => item.barcode),
        barcodeValue,
      ]),
    [products, barcodeValue],
  );

  function handleRegenerate() {
    setBarcodeValue(nextCode);
    setBarcodeError(null);
    setFormError(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const trimmed = barcodeValue.trim();
    if (trimmed) {
      if (trimmed.length < 3) {
        setBarcodeError("El código de barras debe tener al menos 3 caracteres.");
        return;
      }
      const duplicate = products.some(
        (item) =>
          item.id !== product.id &&
          item.barcode.toLowerCase() === trimmed.toLowerCase(),
      );
      if (duplicate) {
        setBarcodeError("Ya existe un producto con ese código de barras.");
        return;
      }
    }

    setSaving(true);
    setBarcodeError(null);
    setFormError(null);
    try {
      const updated = await updateProductBarcode(product.id, trimmed);
      toast.success(
        updated.barcode === product.barcode
          ? "Se mantuvo el código de barras actual"
          : "Código de barras actualizado correctamente",
      );
      onClose();
    } catch (caught) {
      const message = getApiErrorMessage(caught);
      setFormError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogContent
      showCloseButton={false}
      className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden border border-line-strong bg-card p-0 text-card-foreground sm:max-w-md"
    >
      <DialogHeader className="relative shrink-0 border-b border-border px-4 py-3.5 pr-12 sm:px-5 sm:pr-14">
        <DialogTitle className="text-base font-semibold text-foreground">
          Editar código de barras
        </DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">
          {product.name} · Código actual: {product.barcode}
        </DialogDescription>
        <DialogClose
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute top-3 right-3 text-muted-foreground hover:text-foreground"
              aria-label="Cerrar"
              disabled={saving}
            />
          }
        >
          <XIcon />
        </DialogClose>
      </DialogHeader>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <div className="flex flex-col gap-4">
            {formError ? (
              <Alert variant="destructive" className="border-danger/30 bg-danger/10">
                <TriangleAlertIcon />
                <AlertTitle>No se pudo actualizar el código</AlertTitle>
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            ) : null}
            <Field data-invalid={barcodeError ? true : undefined}>
              <FieldLabel htmlFor="barcode-value">Código de barras</FieldLabel>
              <Input
                id="barcode-value"
                value={barcodeValue}
                onChange={(event) => {
                  setBarcodeValue(event.target.value);
                  setBarcodeError(null);
                  setFormError(null);
                }}
                placeholder="PRD######"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={barcodeError ? true : undefined}
                className="h-9 border-line-strong bg-glass font-mono"
              />
              {barcodeError ? (
                <FieldError>{barcodeError}</FieldError>
              ) : (
                <FieldDescription>
                  Dejalo vacío y guardá para conservar el código actual (
                  {product.barcode}).
                </FieldDescription>
              )}
              <div className="pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 border-line-strong bg-glass font-mono whitespace-nowrap"
                  onClick={handleRegenerate}
                  disabled={saving}
                >
                  <RefreshCwIcon data-icon="inline-start" />
                  Regenerar {nextCode}
                </Button>
              </div>
            </Field>
          </div>
        </div>
        <DialogFooter className="mx-0 mb-0 shrink-0 gap-2 rounded-b-xl border-t border-border bg-card px-4 py-3 sm:justify-end sm:px-5">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-10 border-line-strong bg-glass sm:min-w-28"
            onClick={onClose}
            disabled={saving}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            size="lg"
            className="h-10 sm:min-w-36"
            disabled={saving}
          >
            {saving ? "Guardando…" : "Guardar código"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function BarcodesView() {
  const { data, isLoading, error } = useProducts({
    limit: 250,
    sort: "name",
    order: "asc",
  });
  const products = useMemo(() => data?.data ?? [], [data]);

  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Product | null>(null);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return products;
    return products.filter(
      (product) =>
        product.name.toLowerCase().includes(query) ||
        product.barcode.toLowerCase().includes(query),
    );
  }, [products, search]);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {error ? (
        <Alert variant="destructive" className="border-danger/30 bg-danger/10">
          <TriangleAlertIcon />
          <AlertTitle>No se pudieron cargar los códigos de barras</AlertTitle>
          <AlertDescription>{getApiErrorMessage(error)}</AlertDescription>
        </Alert>
      ) : null}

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
            placeholder="Buscar por producto o código de barras…"
            aria-label="Buscar códigos de barras"
            className="h-9 border-line-strong bg-glass pl-9"
          />
        </div>
      </Card>

      <Card className="min-w-0 gap-0 overflow-hidden border border-border bg-card py-0 ring-0">
        {isLoading && !data ? (
          <div className="flex flex-col gap-3 p-4 sm:p-5">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="flex items-center gap-4">
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-5 w-32" />
                <Skeleton className="ml-auto h-8 w-44" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <Empty className="border border-dashed border-line-strong py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {search.trim() ? <SearchXIcon /> : <BarcodeIcon />}
              </EmptyMedia>
              <EmptyTitle>
                {search.trim()
                  ? "No se encontraron códigos"
                  : "Todavía no hay productos"}
              </EmptyTitle>
              <EmptyDescription>
                {search.trim()
                  ? "Probá con otro nombre o código de barras."
                  : "Creá un producto para generar su código de barras."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[660px]">
              <TableHeader className="bg-panel">
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="min-w-[200px] py-2.5 pl-4 text-muted-foreground sm:pl-5">
                    Producto
                  </TableHead>
                  <TableHead className="py-2.5 text-muted-foreground">
                    Código de barras
                  </TableHead>
                  <TableHead className="py-2.5 text-muted-foreground">
                    Unidad
                  </TableHead>
                  <TableHead className="py-2.5 pr-4 text-right text-muted-foreground sm:pr-5">
                    Acciones
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((product) => (
                  <TableRow key={product.id} className="border-border hover:bg-glass">
                    <TableCell className="min-w-[200px] py-3 pl-4 align-middle sm:pl-5">
                      <p className="text-sm font-medium text-pretty text-foreground">
                        {product.name}
                      </p>
                    </TableCell>
                    <TableCell className="py-3 align-middle">
                      <span className="font-mono text-sm whitespace-nowrap text-foreground">
                        {product.barcode}
                      </span>
                    </TableCell>
                    <TableCell className="py-3 align-middle">
                      <UnitBadge unit={product.sale_unit} />
                    </TableCell>
                    <TableCell className="py-3 pr-4 text-right align-middle whitespace-nowrap sm:pr-5">
                      <div className="flex items-center justify-end whitespace-nowrap">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 gap-1.5 border-line-strong bg-glass whitespace-nowrap"
                          onClick={() => setEditing(product)}
                        >
                          <PencilIcon data-icon="inline-start" />
                          Editar código de barras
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

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        {editing ? (
          <BarcodeEditContent
            key={editing.id}
            product={editing}
            products={products}
            onClose={() => setEditing(null)}
          />
        ) : null}
      </Dialog>
    </div>
  );
}

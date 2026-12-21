"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  CircleCheckIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  FileUpIcon,
  InfoIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { UnitBadge } from "@/components/shared/status-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  exportProductsCsv,
  getApiErrorMessage,
  importProductsCsv,
} from "@/lib/api";
import {
  parseProductsCsv,
  sampleProductsCsv,
  type CsvPreview,
} from "@/lib/csv";
import {
  formatCurrency,
  formatDate,
  formatQuantity,
  todayDateInput,
} from "@/lib/format";
import { useProducts } from "@/lib/hooks";
import type { CsvImportResult } from "@/lib/types";
import { cn } from "@/lib/utils";

const EXPECTED_COLUMNS =
  "nombre;descripcion;codigo_barras;precio;stock;stock_minimo;unidad;vencimiento";

interface LoadedFile {
  name: string;
  size: number;
  text: string;
  preview: CsvPreview;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString("es-AR", { maximumFractionDigits: 1 })} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("es-AR", { maximumFractionDigits: 1 })} MB`;
}

function downloadCsvFile(fileName: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export default function ImportPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const { data: productsPage } = useProducts({ limit: 250 });
  const products = productsPage?.data ?? [];

  const [loaded, setLoaded] = useState<LoadedFile | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<CsvImportResult | null>(null);

  const preview = loaded?.preview ?? null;
  const validRows = preview?.rows.filter((row) => row.valid) ?? [];
  const invalidRows = preview?.rows.filter((row) => !row.valid) ?? [];
  const validationErrors = preview
    ? preview.rows.flatMap((row) =>
        row.errors.map((message) => ({ row: row.row, message })),
      )
    : [];

  async function handleFile(file: File | undefined) {
    setLoaded(null);
    setFileError(null);
    setImportResult(null);
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) {
      setFileError("Seleccioná un archivo con extensión .csv.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFileError("El archivo supera los 5 MB permitidos para la importación.");
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseProductsCsv(text, {
        existingBarcodes: products.map((product) => product.barcode),
      });
      if (parsed.fatalError) {
        setFileError(parsed.fatalError);
        return;
      }
      setLoaded({ name: file.name, size: file.size, text, preview: parsed });
    } catch {
      setFileError("No se pudo leer el archivo. Verificá que sea un CSV de texto.");
    }
  }

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    try {
      const csv = await exportProductsCsv();
      downloadCsvFile(`stockly-inventario-${todayDateInput()}.csv`, csv);
      const dataRows = Math.max(0, csv.trim().split(/\r?\n/).length - 1);
      toast.success(
        `Inventario exportado: ${dataRows} ${dataRows === 1 ? "producto" : "productos"} en CSV`,
      );
    } catch (caught) {
      toast.error(getApiErrorMessage(caught));
    } finally {
      setExporting(false);
    }
  }

  function handleTemplate() {
    downloadCsvFile("stockly-plantilla-productos.csv", sampleProductsCsv());
    toast.success("Plantilla CSV descargada");
  }

  async function handleImport() {
    if (!loaded || importing || validRows.length === 0) return;
    setImporting(true);
    setFileError(null);
    try {
      const result = await importProductsCsv(loaded.text);
      setImportResult(result);
      setLoaded(null);
      if (result.imported > 0) {
        toast.success(
          `Se importaron ${result.imported} ${result.imported === 1 ? "producto" : "productos"} al inventario`,
        );
      }
      if (result.skipped > 0) {
        toast.warning(
          `${result.skipped} ${result.skipped === 1 ? "fila quedó fuera" : "filas quedaron fuera"} por errores de validación`,
        );
      }
    } catch (caught) {
      const message = getApiErrorMessage(caught);
      setFileError(message);
      toast.error(message);
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-5">
      <PageHeader
        title="Importar / Exportar CSV"
        description="Descargá tu inventario en CSV o cargá productos de forma masiva con vista previa y validación antes de importar."
      />

      <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
        <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2">
            <DownloadIcon className="size-4 text-brand" aria-hidden />
            <CardTitle className="text-base font-semibold text-foreground">
              Exportar inventario
            </CardTitle>
          </div>
          <CardDescription className="text-sm text-pretty text-muted-foreground">
            Se descarga un archivo separado por punto y coma con todos los
            productos, sus cantidades exactas (los kilogramos conservan hasta tres
            decimales) y la columna <code className="font-mono text-xs">unidad</code>{" "}
            con valores <code className="font-mono text-xs">unit</code> o{" "}
            <code className="font-mono text-xs">kg</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <p className="text-sm text-pretty text-muted-foreground">
            {products.length === 0
              ? "Todavía no hay productos para exportar."
              : `${products.length} ${products.length === 1 ? "producto listo" : "productos listos"} para exportar.`}
          </p>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href="/products/export-view"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "h-10 gap-2 border-line-strong bg-glass px-4",
              )}
            >
              <FileSpreadsheetIcon data-icon="inline-start" />
              Vista previa de exportación
            </Link>
            <Button
              type="button"
              size="lg"
              className="h-10 shrink-0 gap-2 px-4"
              onClick={() => void handleExport()}
              disabled={exporting}
            >
              <DownloadIcon data-icon="inline-start" />
              {exporting ? "Exportando…" : "Exportar CSV"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
        <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2">
            <FileUpIcon className="size-4 text-brand" aria-hidden />
            <CardTitle className="text-base font-semibold text-foreground">
              Importar productos
            </CardTitle>
          </div>
          <CardDescription className="text-sm text-pretty text-muted-foreground">
            El archivo se analiza en tu navegador y se valida antes de guardarse
            en los datos de demostración. Las filas con errores no se importan.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 p-4 sm:p-5">
          <label
            htmlFor="csv-file"
            onDragOver={(event) => {
              event.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragActive(false);
              void handleFile(event.dataTransfer.files?.[0]);
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center transition-colors outline-none focus-within:ring-2 focus-within:ring-ring",
              dragActive
                ? "border-brand bg-brand/5"
                : "border-line-strong bg-glass hover:bg-hover",
            )}
          >
            <span className="flex size-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <FileUpIcon className="size-5" aria-hidden />
            </span>
            <span className="text-sm font-medium text-foreground">
              Seleccionar archivo CSV o arrastralo hasta acá
            </span>
            <span className="text-sm text-muted-foreground">
              Hasta 5 MB · separado por punto y coma (;) o coma (,)
            </span>
            <input
              ref={inputRef}
              id="csv-file"
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                void handleFile(file);
              }}
            />
          </label>

          {fileError ? (
            <Alert variant="destructive" className="border-danger/30 bg-danger/10">
              <TriangleAlertIcon />
              <AlertTitle>No se pudo procesar el archivo</AlertTitle>
              <AlertDescription>{fileError}</AlertDescription>
            </Alert>
          ) : null}

          {importResult ? (
            <Alert
              className={cn(
                importResult.imported > 0
                  ? "border-success/30 bg-success/10 text-success"
                  : "border-warning/30 bg-warning/10 text-warning",
              )}
              role="status"
            >
              {importResult.imported > 0 ? (
                <CircleCheckIcon />
              ) : (
                <TriangleAlertIcon />
              )}
              <AlertTitle>
                {importResult.imported > 0
                  ? "Importación completada"
                  : "No se importó ningún producto"}
              </AlertTitle>
              <AlertDescription className="text-muted-foreground">
                <span className="font-medium text-foreground tabular-nums">
                  {importResult.imported}
                </span>{" "}
                {importResult.imported === 1
                  ? "producto agregado"
                  : "productos agregados"}{" "}
                de{" "}
                <span className="font-medium text-foreground tabular-nums">
                  {importResult.total}
                </span>{" "}
                {importResult.total === 1 ? "fila" : "filas"}.
                {importResult.errors.length > 0 ? (
                  <span className="mt-2 block">
                    Filas omitidas:{" "}
                    <span className="text-foreground">
                      {importResult.errors
                        .map(
                          (item) =>
                            `fila ${item.row} (${item.message.replace(/\.$/, "")})`,
                        )
                        .join("; ")}
                      .
                    </span>
                  </span>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}

          {loaded && preview ? (
            <div className="flex min-w-0 flex-col gap-3">
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-glass px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {loaded.name}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatFileSize(loaded.size)} ·{" "}
                    {preview.rows.length}{" "}
                    {preview.rows.length === 1 ? "fila" : "filas"} · separador{" "}
                    <code className="font-mono">
                      {preview.separator === ";" ? "punto y coma" : "coma"}
                    </code>
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    className="border-transparent bg-success/12 text-success tabular-nums"
                  >
                    {validRows.length} {validRows.length === 1 ? "válida" : "válidas"}
                  </Badge>
                  {invalidRows.length > 0 ? (
                    <Badge
                      variant="outline"
                      className="border-transparent bg-danger/12 text-danger tabular-nums"
                    >
                      {invalidRows.length}{" "}
                      {invalidRows.length === 1 ? "con error" : "con errores"}
                    </Badge>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 gap-1.5 text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      setLoaded(null);
                      setFileError(null);
                    }}
                    disabled={importing}
                  >
                    <XIcon data-icon="inline-start" />
                    Quitar
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-border">
                <Table className="min-w-[860px]">
                  <TableHeader className="bg-panel">
                    <TableRow className="border-border hover:bg-transparent">
                      <TableHead className="py-2.5 pl-3 text-muted-foreground">
                        Fila
                      </TableHead>
                      <TableHead className="py-2.5 text-muted-foreground">
                        Nombre
                      </TableHead>
                      <TableHead className="py-2.5 text-muted-foreground">
                        Código
                      </TableHead>
                      <TableHead className="py-2.5 text-muted-foreground">
                        Unidad
                      </TableHead>
                      <TableHead className="py-2.5 text-right text-muted-foreground">
                        Precio
                      </TableHead>
                      <TableHead className="py-2.5 text-right text-muted-foreground">
                        Stock
                      </TableHead>
                      <TableHead className="py-2.5 text-right text-muted-foreground">
                        Mínimo
                      </TableHead>
                      <TableHead className="py-2.5 text-muted-foreground">
                        Vencimiento
                      </TableHead>
                      <TableHead className="py-2.5 pr-3 text-muted-foreground">
                        Estado
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.rows.map((row) => (
                      <TableRow
                        key={row.row}
                        className={cn(
                          "border-border hover:bg-glass",
                          !row.valid && "bg-danger/[0.04]",
                        )}
                      >
                        <TableCell className="py-2.5 pl-3 align-top text-sm text-muted-foreground tabular-nums">
                          {row.row}
                        </TableCell>
                        <TableCell className="max-w-52 py-2.5 align-top text-sm font-medium text-pretty text-foreground">
                          {row.name || "—"}
                        </TableCell>
                        <TableCell className="py-2.5 align-top font-mono text-xs text-muted-foreground">
                          {row.barcode || "Automático"}
                        </TableCell>
                        <TableCell className="py-2.5 align-top">
                          {row.unit ? (
                            <UnitBadge unit={row.unit} />
                          ) : (
                            <span className="text-sm text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="py-2.5 text-right align-top text-sm text-foreground tabular-nums whitespace-nowrap">
                          {row.price != null ? formatCurrency(row.price) : "—"}
                        </TableCell>
                        <TableCell className="py-2.5 text-right align-top text-sm text-foreground tabular-nums whitespace-nowrap">
                          {row.stock != null && row.unit
                            ? formatQuantity(row.stock, row.unit)
                            : "—"}
                        </TableCell>
                        <TableCell className="py-2.5 text-right align-top text-sm text-muted-foreground tabular-nums whitespace-nowrap">
                          {row.minStock != null && row.unit
                            ? formatQuantity(row.minStock, row.unit)
                            : "—"}
                        </TableCell>
                        <TableCell className="py-2.5 align-top text-sm text-muted-foreground tabular-nums whitespace-nowrap">
                          {row.expiration ? formatDate(row.expiration) : "—"}
                        </TableCell>
                        <TableCell className="py-2.5 pr-3 align-top">
                          {row.valid ? (
                            <Badge
                              variant="outline"
                              className="border-transparent bg-success/12 text-success"
                            >
                              Lista
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="border-transparent bg-danger/12 text-danger"
                            >
                              Con errores
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {validationErrors.length > 0 ? (
                <Alert className="border-danger/30 bg-danger/10">
                  <TriangleAlertIcon />
                  <AlertTitle>Errores de validación</AlertTitle>
                  <AlertDescription>
                    <ul className="flex list-disc flex-col gap-1 pl-4 text-muted-foreground">
                      {validationErrors.map((item, index) => (
                        <li key={`${item.row}-${index}`}>
                          Fila {item.row} ({item.message.replace(/\.$/, "")}).
                        </li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              ) : null}

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-pretty text-muted-foreground">
                  {validRows.length === 0
                    ? "Corregí los errores del archivo para poder importar."
                    : `Se importarán ${validRows.length} ${validRows.length === 1 ? "producto válido" : "productos válidos"}.${invalidRows.length > 0 ? ` Las ${invalidRows.length} filas con errores se omiten.` : ""}`}
                </p>
                <Button
                  type="button"
                  size="lg"
                  className="h-10 shrink-0 gap-2 px-4"
                  onClick={() => void handleImport()}
                  disabled={importing || validRows.length === 0}
                >
                  <FileSpreadsheetIcon data-icon="inline-start" />
                  {importing
                    ? "Importando…"
                    : `Importar ${validRows.length} ${validRows.length === 1 ? "producto" : "productos"}`}
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
        <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <FileSpreadsheetIcon className="size-4 text-brand" aria-hidden />
                <CardTitle className="text-base font-semibold text-foreground">
                  Formato del archivo
                </CardTitle>
              </div>
              <CardDescription className="mt-1 text-sm text-pretty text-muted-foreground">
                Usá estos encabezados para que los productos se importen sin
                errores. El orden de las columnas no es obligatorio.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 shrink-0 gap-1.5 border-line-strong bg-glass whitespace-nowrap"
              onClick={handleTemplate}
            >
              <DownloadIcon data-icon="inline-start" />
              Descargar plantilla
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 p-4 sm:p-5">
          <code className="block overflow-x-auto rounded-lg border border-border bg-deep px-3 py-2.5 font-mono text-xs whitespace-nowrap text-brand">
            {EXPECTED_COLUMNS}
          </code>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="font-medium text-foreground">nombre</dt>
              <dd className="text-muted-foreground">
                Nombre visible del producto (obligatorio).
              </dd>
            </div>
            <div>
              <dt className="font-medium text-foreground">unidad</dt>
              <dd className="text-muted-foreground">
                <code className="font-mono text-xs">unit</code> o{" "}
                <code className="font-mono text-xs">kg</code>.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-foreground">precio</dt>
              <dd className="text-muted-foreground">
                Importe en pesos, con hasta dos decimales.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-foreground">stock y stock_minimo</dt>
              <dd className="text-muted-foreground">
                Enteros para unidad; hasta tres decimales para kilogramos. Se
                acepta coma o punto como separador decimal.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-foreground">codigo_barras</dt>
              <dd className="text-muted-foreground">
                Opcional. Si falta, se genera como PRD######.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-foreground">vencimiento</dt>
              <dd className="text-muted-foreground">
                Opcional, en formato AAAA-MM-DD.
              </dd>
            </div>
          </dl>
          <Alert className="border-brand/25 bg-brand/10 text-brand">
            <InfoIcon />
            <AlertTitle>Importación en modo demo</AlertTitle>
            <AlertDescription className="text-muted-foreground">
              Los productos importados se guardan en este navegador junto con el
              resto de los datos de demostración. Si un producto importado queda
              con stock bajo, se genera su alerta en Notificaciones.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    </div>
  );
}

"use client";

import { useRef, useState } from "react";
import {
  CircleCheckIcon,
  FileSpreadsheetIcon,
  FileUpIcon,
  InfoIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const EXPECTED_COLUMNS =
  "nombre;descripcion;codigo_barras;precio;stock;stock_minimo;unidad;vencimiento";

interface Preview {
  fileName: string;
  dataRows: number;
  headers: string[];
}

export default function ImportPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File | undefined) {
    setPreview(null);
    setError(null);
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("El archivo supera los 5 MB permitidos para la vista previa.");
      return;
    }
    try {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        setError(
          "El archivo no tiene filas de datos. Debe incluir una fila de encabezados y al menos un producto.",
        );
        return;
      }
      const separator = lines[0].includes(";") ? ";" : ",";
      const headers = lines[0]
        .split(separator)
        .map((header) => header.trim())
        .filter(Boolean);
      setPreview({
        fileName: file.name,
        dataRows: lines.length - 1,
        headers,
      });
    } catch {
      setError("No se pudo leer el archivo. Verificá que sea un CSV de texto.");
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-5">
      <PageHeader
        title="Importar CSV"
        description="Cargá productos de forma masiva desde una planilla con columnas separadas por punto y coma o coma."
      />

      <Alert className="border-brand/25 bg-brand/10 text-brand">
        <InfoIcon />
        <AlertTitle>Vista previa de demostración</AlertTitle>
        <AlertDescription className="text-muted-foreground">
          El archivo se analiza localmente en tu navegador y no se envía a
          ningún servidor. La importación definitiva se procesa en el backend
          Flask de Stockly.
        </AlertDescription>
      </Alert>

      <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
        <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
          <CardTitle className="text-base font-semibold text-foreground">
            Seleccionar archivo
          </CardTitle>
          <CardDescription className="text-sm text-muted-foreground">
            Formato esperado: CSV con encabezados en la primera fila.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 p-4 sm:p-5">
          <label
            htmlFor="csv-file"
            className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong bg-glass px-4 py-8 text-center transition-colors outline-none hover:bg-hover focus-within:ring-2 focus-within:ring-ring"
          >
            <span className="flex size-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <FileUpIcon className="size-5" aria-hidden />
            </span>
            <span className="text-sm font-medium text-foreground">
              Seleccionar archivo CSV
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
                void handleFile(event.target.files?.[0]);
              }}
            />
          </label>

          {error ? (
            <Alert variant="destructive" className="border-danger/30 bg-danger/10">
              <TriangleAlertIcon />
              <AlertTitle>No se pudo procesar el archivo</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          {preview ? (
            <Alert className="border-success/30 bg-success/10 text-success">
              <CircleCheckIcon />
              <AlertTitle>Archivo listo para importar</AlertTitle>
              <AlertDescription className="text-muted-foreground">
                <span className="font-medium text-foreground">
                  {preview.fileName}
                </span>{" "}
                contiene{" "}
                <span className="font-medium text-foreground tabular-nums">
                  {preview.dataRows}
                </span>{" "}
                {preview.dataRows === 1
                  ? "fila de producto"
                  : "filas de productos"}
                . Columnas detectadas:{" "}
                <span className="font-mono text-xs text-foreground">
                  {preview.headers.join(", ")}
                </span>
                .
              </AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
        <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2">
            <FileSpreadsheetIcon className="size-4 text-brand" aria-hidden />
            <CardTitle className="text-base font-semibold text-foreground">
              Columnas esperadas
            </CardTitle>
          </div>
          <CardDescription className="text-sm text-muted-foreground">
            Usá estos encabezados para que los productos se carguen sin errores.
          </CardDescription>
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
                Enteros para unidad; hasta tres decimales para kilogramos.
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
        </CardContent>
      </Card>
    </div>
  );
}

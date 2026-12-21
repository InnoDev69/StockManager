import { round2, round3 } from "@/lib/format";
import type { Product, SaleUnit } from "@/lib/types";

export const CSV_HEADERS = [
  "nombre",
  "descripcion",
  "codigo_barras",
  "precio",
  "stock",
  "stock_minimo",
  "unidad",
  "vencimiento",
] as const;

const REQUIRED_HEADERS = ["nombre", "unidad", "precio", "stock", "stock_minimo"] as const;

export interface CsvPreviewRow {
  row: number;
  name: string;
  description: string;
  barcode: string;
  price: number | null;
  stock: number | null;
  minStock: number | null;
  unit: SaleUnit | null;
  expiration: string | null;
  errors: string[];
  valid: boolean;
}

export interface CsvPreview {
  separator: ";" | ",";
  headers: string[];
  rows: CsvPreviewRow[];
  fatalError: string | null;
}

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "_");
}

function detectSeparator(firstLine: string): ";" | "," {
  return firstLine.includes(";") ? ";" : ",";
}

function splitCsvRows(text: string, separator: ";" | ","): string[][] {
  const files: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === separator) {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      files.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }
  row.push(field);
  files.push(row);

  return files
    .map((cells) => cells.map((cell) => cell.trim()))
    .filter((cells) => cells.some((cell) => cell !== ""));
}

interface ParsedNumber {
  value: number;
  decimals: number;
}

function parseCsvNumber(raw: string): ParsedNumber | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let normalized = trimmed;
  if (normalized.includes(",") && normalized.includes(".")) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else if (normalized.includes(",")) {
    normalized = normalized.replace(",", ".");
  }
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  const fraction = normalized.split(".")[1] ?? "";
  return { value, decimals: fraction.replace(/0+$/, "").length };
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

export function parseProductsCsv(
  text: string,
  options: { existingBarcodes?: Iterable<string> } = {},
): CsvPreview {
  const clean = text.replace(/^\uFEFF/, "");
  const emptyPreview: CsvPreview = {
    separator: ";",
    headers: [],
    rows: [],
    fatalError: null,
  };

  if (!clean.trim()) {
    return { ...emptyPreview, fatalError: "El archivo está vacío. Cargá un CSV con encabezados y al menos un producto." };
  }

  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const separator = detectSeparator(firstLine);
  const matrix = splitCsvRows(clean, separator);
  if (matrix.length === 0) {
    return { ...emptyPreview, fatalError: "No se encontraron filas en el archivo." };
  }

  const headers = matrix[0].map(normalizeHeader);
  const missing = REQUIRED_HEADERS.filter((required) => !headers.includes(required));
  if (missing.length > 0) {
    return {
      ...emptyPreview,
      separator,
      headers,
      fatalError: `Faltan columnas obligatorias: ${missing.join(", ")}.`,
    };
  }

  if (matrix.length < 2) {
    return {
      ...emptyPreview,
      separator,
      headers,
      fatalError:
        "El archivo no tiene filas de datos. Debe incluir una fila de encabezados y al menos un producto.",
    };
  }

  const existing = new Set(
    [...(options.existingBarcodes ?? [])].map((barcode) => barcode.trim().toLowerCase()),
  );
  const seenBarcodes = new Set<string>();
  const rows: CsvPreviewRow[] = [];

  for (let index = 1; index < matrix.length; index += 1) {
    const cells = matrix[index];
    const record: Record<string, string> = {};
    headers.forEach((header, headerIndex) => {
      record[header] = cells[headerIndex] ?? "";
    });

    const errors: string[] = [];
    const name = (record.nombre ?? "").trim();
    if (!name) {
      errors.push("El nombre es obligatorio.");
    } else if (name.length < 2) {
      errors.push("El nombre debe tener al menos 2 caracteres.");
    }

    const rawUnit = (record.unidad ?? "").trim().toLowerCase();
    let unit: SaleUnit | null = null;
    if (rawUnit !== "unit" && rawUnit !== "kg") {
      errors.push("La unidad debe ser 'unit' o 'kg'.");
    } else {
      unit = rawUnit;
    }

    const rawPrice = parseCsvNumber(record.precio ?? "");
    let price: number | null = null;
    if (!(record.precio ?? "").trim()) {
      errors.push("El precio es obligatorio.");
    } else if (!rawPrice) {
      errors.push("El precio no es un número válido.");
    } else if (rawPrice.decimals > 2) {
      errors.push("El precio acepta hasta 2 decimales.");
    } else {
      price = round2(rawPrice.value);
    }

    const rawStock = parseCsvNumber(record.stock ?? "");
    let stock: number | null = null;
    if (!(record.stock ?? "").trim()) {
      errors.push("El stock es obligatorio.");
    } else if (!rawStock) {
      errors.push("El stock no es un número válido.");
    } else if (unit === "unit" && !Number.isInteger(rawStock.value)) {
      errors.push("El stock debe ser un número entero para productos por unidad.");
    } else if (unit === "kg" && rawStock.decimals > 3) {
      errors.push("El stock acepta hasta 3 decimales en productos por kilogramo.");
    } else {
      stock = unit === "kg" ? round3(rawStock.value) : rawStock.value;
    }

    const rawMinStock = parseCsvNumber(record.stock_minimo ?? "");
    let minStock: number | null = null;
    if (!(record.stock_minimo ?? "").trim()) {
      errors.push("El stock mínimo es obligatorio.");
    } else if (!rawMinStock) {
      errors.push("El stock mínimo no es un número válido.");
    } else if (unit === "unit" && !Number.isInteger(rawMinStock.value)) {
      errors.push(
        "El stock mínimo debe ser un número entero para productos por unidad.",
      );
    } else if (unit === "kg" && rawMinStock.decimals > 3) {
      errors.push(
        "El stock mínimo acepta hasta 3 decimales en productos por kilogramo.",
      );
    } else {
      minStock = unit === "kg" ? round3(rawMinStock.value) : rawMinStock.value;
    }

    const barcode = (record.codigo_barras ?? "").trim();
    if (barcode) {
      if (barcode.length < 3) {
        errors.push("El código de barras debe tener al menos 3 caracteres.");
      } else if (existing.has(barcode.toLowerCase())) {
        errors.push("Ya existe un producto con ese código de barras.");
      } else if (seenBarcodes.has(barcode.toLowerCase())) {
        errors.push("El código de barras está repetido en el archivo.");
      } else {
        seenBarcodes.add(barcode.toLowerCase());
      }
    }

    const rawExpiration = (record.vencimiento ?? "").trim();
    let expiration: string | null = null;
    if (rawExpiration) {
      if (!isValidIsoDate(rawExpiration)) {
        errors.push("La fecha de vencimiento debe tener formato AAAA-MM-DD.");
      } else {
        expiration = rawExpiration;
      }
    }

    rows.push({
      row: index,
      name,
      description: (record.descripcion ?? "").trim(),
      barcode,
      price,
      stock,
      minStock,
      unit,
      expiration,
      errors,
      valid: errors.length === 0,
    });
  }

  return { separator, headers, rows, fatalError: null };
}

export function csvField(value: string): string {
  if (/[;"\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** Mantiene los decimales exactos de kg (hasta 3) sin notación científica. */
export function csvDecimal(value: number, maxDecimals: number): string {
  const factor = 10 ** maxDecimals;
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return rounded.toFixed(maxDecimals).replace(/\.?0+$/, "") || "0";
}

export function productsToCsv(products: Product[]): string {
  const lines = [CSV_HEADERS.join(";")];
  for (const product of products) {
    const stock = product.sale_unit === "kg" ? csvDecimal(round3(product.stock), 3) : String(Math.trunc(product.stock));
    const minStock = product.sale_unit === "kg" ? csvDecimal(round3(product.min_stock), 3) : String(Math.trunc(product.min_stock));
    const cells = [
      product.name,
      product.description,
      product.barcode,
      round2(product.price).toFixed(2),
      stock,
      minStock,
      product.sale_unit,
      product.expiration_date ?? "",
    ].map((cell) => csvField(String(cell)));
    lines.push(cells.join(";"));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function sampleProductsCsv(): string {
  const lines = [
    CSV_HEADERS.join(";"),
    "Producto de ejemplo;Descripción opcional;PRD200001;1500.50;10;3;unit;2027-12-31",
    "Queso de prueba;Venta por kilogramo;;8900;1.5;0.25;kg;",
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

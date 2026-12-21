import type { Product, SaleUnit } from "@/lib/types";

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round3(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe < 0 ? "-" : "";
  const amount = Math.abs(safe).toLocaleString("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}$${amount}`;
}

export function formatKg(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString("es-AR", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
}

/** Always includes the unit: "1,500 kg" or "3 u". */
export function formatQuantity(value: number, unit: SaleUnit): string {
  if (unit === "kg") return `${formatKg(value)} kg`;
  return `${Math.trunc(value)} u`;
}

/** Compact label for lists and buttons: "1,500 kg" or "3 u". */
export function formatQuantityShort(value: number, unit: SaleUnit): string {
  return formatQuantity(value, unit);
}

export function formatPricePerUnit(price: number, unit: SaleUnit): string {
  return `${formatCurrency(price)}/${unit === "kg" ? "kg" : "u"}`;
}

export function formatStockDisponible(stock: number, unit: SaleUnit): string {
  return `${formatQuantity(stock, unit)} disp.`;
}

export function quantityToInput(value: number, unit: SaleUnit): string {
  if (unit === "unit") return String(Math.trunc(value));
  return value
    .toFixed(3)
    .replace(/0+$/, "")
    .replace(/\.$/, "")
    .replace(".", ",");
}

export function formatProductCount(count: number): string {
  return `${count} ${count === 1 ? "producto" : "productos"}`;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function parseApiDate(value?: string | null): Date | null {
  if (!value) return null;
  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/,
  );
  if (!match) return null;
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4] ?? 0),
    Number(match[5] ?? 0),
    Number(match[6] ?? 0),
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

/** DD/MM/YYYY or DD/MM/YYYY HH:mm. Never exposes raw ISO strings. */
export function formatDate(value?: string | null, withTime = false): string {
  const date = parseApiDate(value);
  if (!date) return "—";
  const base = `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
  return withTime ? `${base} ${pad(date.getHours())}:${pad(date.getMinutes())}` : base;
}

/** DD/MM/YYYY HH:mm for in-memory Date values (e.g. scan movements). */
export function formatDateTime(date: Date): string {
  const base = `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
  return `${base} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function toDateInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toApiDateTime(date: Date): string {
  return `${toDateInputValue(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function todayDateInput(): string {
  return toDateInputValue(new Date());
}

export function validateDateRange(from: string, to: string): string | null {
  if (from && to && from > to) {
    return "La fecha desde no puede ser posterior a la fecha hasta.";
  }
  return null;
}

interface NumericParts {
  negative: boolean;
  intPart: string;
  fracPart: string;
}

type AnalyzeResult = NumericParts | { error: string };

function analyzeNumeric(raw: string): AnalyzeResult {
  const trimmed = raw.trim();
  if (!trimmed) return { error: "empty" };
  if (trimmed.includes(",") && trimmed.includes(".")) {
    return { error: "Usá un solo separador decimal (punto o coma)." };
  }
  const normalized = trimmed.replace(",", ".");
  const negative = normalized.startsWith("-");
  const body = negative ? normalized.slice(1) : normalized;
  if (!body || body === "." || !/^\d*(?:\.\d*)?$/.test(body)) {
    return { error: "invalid" };
  }
  const [rawInt, rawFrac = ""] = body.split(".");
  const intPart = rawInt || "0";
  if (!intPart) return { error: "invalid" };
  return { negative, intPart, fracPart: rawFrac };
}

export type ParseResult =
  | { ok: true; value: number; decimals: number }
  | { ok: false; message: string };

export function parseQuantityInput(
  raw: string,
  unit: SaleUnit,
  options: { allowZero?: boolean } = {},
): ParseResult {
  const parsed = analyzeNumeric(raw);
  if ("error" in parsed) {
    return {
      ok: false,
      message: parsed.error === "empty" ? "Ingresá una cantidad válida" : parsed.error === "invalid" ? "Ingresá una cantidad válida" : parsed.error,
    };
  }
  if (parsed.negative) {
    return { ok: false, message: "La cantidad no puede ser negativa" };
  }
  if (unit === "unit") {
    if (/[1-9]/.test(parsed.fracPart)) {
      return {
        ok: false,
        message: "Los productos por unidad aceptan solo cantidades enteras",
      };
    }
    const value = Number(parsed.intPart);
    if (value === 0 && !options.allowZero) {
      return { ok: false, message: "La cantidad debe ser mayor a 0" };
    }
    return { ok: true, value, decimals: 0 };
  }
  if (parsed.fracPart.length > 3) {
    return {
      ok: false,
      message: "Las cantidades en kg aceptan hasta 3 decimales",
    };
  }
  const value = round3(Number(`${parsed.intPart}.${parsed.fracPart || "0"}`));
  if (value === 0 && !options.allowZero) {
    return { ok: false, message: "La cantidad debe ser mayor a 0" };
  }
  return { ok: true, value, decimals: parsed.fracPart.length };
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function parseStockInput(
  raw: string,
  unit: SaleUnit,
  label: string,
): ParseResult {
  const parsed = analyzeNumeric(raw);
  if ("error" in parsed) {
    if (parsed.error === "empty") return { ok: false, message: `Ingresá ${label}.` };
    if (parsed.error === "invalid") {
      return { ok: false, message: `Ingresá un valor válido para ${label}.` };
    }
    return { ok: false, message: parsed.error };
  }
  if (parsed.negative) {
    return { ok: false, message: `${capitalize(label)} no puede ser negativo.` };
  }
  if (unit === "unit") {
    if (/[1-9]/.test(parsed.fracPart)) {
      return {
        ok: false,
        message: `${capitalize(label)} debe ser un número entero para productos por unidad.`,
      };
    }
    return { ok: true, value: Number(parsed.intPart), decimals: 0 };
  }
  if (parsed.fracPart.length > 3) {
    return {
      ok: false,
      message: `${capitalize(label)} acepta hasta 3 decimales.`,
    };
  }
  return {
    ok: true,
    value: round3(Number(`${parsed.intPart}.${parsed.fracPart || "0"}`)),
    decimals: parsed.fracPart.length,
  };
}

export function parsePriceInput(raw: string): ParseResult {
  const parsed = analyzeNumeric(raw);
  if ("error" in parsed) {
    if (parsed.error === "empty") return { ok: false, message: "Ingresá un precio válido" };
    if (parsed.error === "invalid") return { ok: false, message: "Ingresá un precio válido" };
    return { ok: false, message: parsed.error };
  }
  if (parsed.negative) {
    return { ok: false, message: "El precio no puede ser negativo" };
  }
  if (parsed.fracPart.length > 2) {
    return { ok: false, message: "El precio acepta hasta 2 decimales" };
  }
  return {
    ok: true,
    value: round2(Number(`${parsed.intPart}.${parsed.fracPart || "0"}`)),
    decimals: parsed.fracPart.length,
  };
}

export function parseAmountInput(raw: string, label = "El monto"): ParseResult {
  const parsed = analyzeNumeric(raw);
  if ("error" in parsed) {
    if (parsed.error === "empty") return { ok: false, message: "Ingresá un monto válido" };
    if (parsed.error === "invalid") return { ok: false, message: "Ingresá un monto válido" };
    return { ok: false, message: parsed.error };
  }
  if (parsed.negative) {
    return { ok: false, message: `${label} no puede ser negativo` };
  }
  if (parsed.fracPart.length > 2) {
    return { ok: false, message: `${label} acepta hasta 2 decimales` };
  }
  return {
    ok: true,
    value: round2(Number(`${parsed.intPart}.${parsed.fracPart || "0"}`)),
    decimals: parsed.fracPart.length,
  };
}

export type StockStatus = "ok" | "low" | "out" | "untracked";

export function getStockStatus(
  product: Pick<Product, "track_stock" | "stock" | "min_stock">,
): StockStatus {
  if (!product.track_stock) return "untracked";
  if (product.stock <= 0) return "out";
  if (product.stock <= product.min_stock) return "low";
  return "ok";
}

export function needsStockAlert(
  product: Pick<Product, "track_stock" | "stock" | "min_stock">,
): boolean {
  const status = getStockStatus(product);
  return status === "low" || status === "out";
}

export function stockStatusLabel(status: StockStatus): string {
  switch (status) {
    case "out":
      return "Sin stock";
    case "low":
      return "Stock bajo";
    case "untracked":
      return "Sin control";
    default:
      return "En stock";
  }
}

export function unitLabel(unit: SaleUnit): string {
  return unit === "kg" ? "Kilogramo (kg)" : "Unidad";
}

export function unitShortLabel(unit: SaleUnit): string {
  return unit === "kg" ? "kg" : "u";
}

export function paymentPending(
  method: string,
  total: number,
  amountPaid: number | null | undefined,
): number {
  if (method === "Fiado") return round2(total);
  if (method === "Mixto") return round2(Math.max(0, total - (amountPaid ?? 0)));
  return 0;
}

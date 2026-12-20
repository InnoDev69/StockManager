import { formatCurrency, formatQuantity, roundMoney, roundQuantity } from "./format"
import type {
  Customer,
  CustomerPayment,
  Product,
  ProductInput,
  Sale,
  SaleInput,
  SaleUnit,
  StocklyState,
} from "./types"
import { CASH_METHODS } from "./types"

/* ── Consultas ────────────────────────────────────────────────── */

export function isLowStock(product: Product): boolean {
  return product.stock <= product.minStock
}

export function isOutOfStock(product: Product): boolean {
  return product.stock <= 0
}

/** Saldo que quedó a crédito (fiado) en una venta. */
export function saleCredit(sale: Sale): number {
  return roundMoney(Math.max(0, sale.total - sale.amountPaid))
}

/** Deuda actual de un cliente: crédito de sus ventas menos abonos. */
export function customerDebt(
  state: Pick<StocklyState, "sales" | "payments">,
  customerId: string,
  excludeSaleId?: string | null
): number {
  const credit = state.sales
    .filter((sale) => sale.customerId === customerId && sale.id !== excludeSaleId)
    .reduce((sum, sale) => sum + saleCredit(sale), 0)
  const paid = state.payments
    .filter((payment) => payment.customerId === customerId)
    .reduce((sum, payment) => sum + payment.amount, 0)
  return roundMoney(Math.max(0, credit - paid))
}

export function totalDebt(state: Pick<StocklyState, "sales" | "payments" | "customers">): number {
  return roundMoney(
    state.customers.reduce((sum, customer) => sum + customerDebt(state, customer.id), 0)
  )
}

export function customerPayments(
  state: Pick<StocklyState, "payments">,
  customerId: string
): CustomerPayment[] {
  return state.payments
    .filter((payment) => payment.customerId === customerId)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
}

/** Productos con stock bajo: primero agotados, luego los más críticos. */
export function lowStockProducts(products: Product[]): Product[] {
  return products
    .filter((product) => isLowStock(product))
    .sort((a, b) => {
      const aRatio = a.stock <= 0 ? -1 : a.stock / Math.max(a.minStock, 1)
      const bRatio = b.stock <= 0 ? -1 : b.stock / Math.max(b.minStock, 1)
      return aRatio - bRatio
    })
}

export function saleItemCount(sale: Sale): number {
  return sale.items.length
}

export function saleUnitCount(sale: Sale): number {
  return sale.items.reduce((sum, item) => sum + item.quantity, 0)
}

export function lineTotal(item: { quantity: number; unitPrice: number }): number {
  return roundMoney(item.quantity * item.unitPrice)
}

export function saleTotalFromItems(
  items: Array<{ quantity: number; unitPrice: number }>
): number {
  return roundMoney(items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0))
}

/* ── Validación de productos ──────────────────────────────────── */

export type ProductField =
  | "name"
  | "description"
  | "barcode"
  | "category"
  | "price"
  | "cost"
  | "unit"
  | "stock"
  | "minStock"

export type ProductErrors = Partial<Record<ProductField, string>>

function stockValueError(value: number, unit: SaleUnit, label: string): string | null {
  if (!Number.isFinite(value)) return `${label} debe ser un número válido`
  if (value < 0) return `${label} no puede ser negativo`
  if (unit === "unit" && !Number.isInteger(value)) {
    return `${label} debe ser un número entero para productos por unidad`
  }
  if (unit === "kg" && Math.abs(value * 1000 - Math.round(value * 1000)) > 1e-6) {
    return `${label} solo admite hasta 3 decimales`
  }
  if (value > 1_000_000) return `${label} es demasiado grande`
  return null
}

export function validateProductInput(
  input: ProductInput,
  products: Product[],
  excludeId?: string
): ProductErrors {
  const errors: ProductErrors = {}

  const name = input.name.trim()
  if (!name) errors.name = "El nombre del producto es obligatorio"
  else if (name.length < 2) errors.name = "El nombre debe tener al menos 2 caracteres"
  else if (name.length > 80) errors.name = "El nombre no puede superar los 80 caracteres"

  if (input.description.length > 240) {
    errors.description = "La descripción no puede superar los 240 caracteres"
  }

  if (!input.category.trim()) errors.category = "Selecciona una categoría"

  if (!Number.isFinite(input.price)) errors.price = "Ingresa un precio válido"
  else if (input.price < 0) errors.price = "El precio no puede ser negativo"
  else if (input.price > 100_000_000) errors.price = "El precio es demasiado alto"

  if (input.cost !== null) {
    if (!Number.isFinite(input.cost)) errors.cost = "Ingresa un costo válido"
    else if (input.cost < 0) errors.cost = "El costo no puede ser negativo"
  }

  if (input.unit !== "unit" && input.unit !== "kg") {
    errors.unit = "Selecciona una unidad de venta válida"
  }

  const barcode = input.barcode.trim()
  if (barcode) {
    if (barcode.length < 3) {
      errors.barcode = "El código de barras debe tener al menos 3 caracteres"
    } else if (barcode.length > 32) {
      errors.barcode = "El código de barras no puede superar los 32 caracteres"
    } else if (
      products.some(
        (product) =>
          product.id !== excludeId &&
          product.barcode.trim().toLowerCase() === barcode.toLowerCase()
      )
    ) {
      errors.barcode = "Ya existe un producto con ese código de barras"
    }
  }

  const unit: SaleUnit = input.unit === "kg" ? "kg" : "unit"
  const stockError = stockValueError(input.stock, unit, "El stock")
  if (stockError) errors.stock = stockError
  const minStockError = stockValueError(input.minStock, unit, "El stock mínimo")
  if (minStockError) errors.minStock = minStockError

  return errors
}

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean)
}

/** Código consecutivo PRD###### para productos sin código de barras. */
export function nextAutoBarcode(products: Product[]): string {
  const used = new Set(products.map((product) => product.barcode.trim().toUpperCase()))
  let next = 100001
  for (const product of products) {
    const match = /^PRD(\d{6})$/.exec(product.barcode.trim().toUpperCase())
    if (match) next = Math.max(next, Number(match[1]) + 1)
  }
  let candidate = `PRD${String(next).padStart(6, "0")}`
  while (used.has(candidate)) {
    next += 1
    candidate = `PRD${String(next).padStart(6, "0")}`
  }
  return candidate
}

/* ── Validación de una venta ──────────────────────────────────── */

export interface ResolvedSaleItem {
  product: Product
  quantity: number
}

export function quantityValueError(quantity: number, unit: SaleUnit): string | null {
  if (!Number.isFinite(quantity)) return "Ingresa una cantidad válida"
  if (quantity <= 0) return "La cantidad debe ser mayor a 0"
  if (unit === "unit" && !Number.isInteger(quantity)) {
    return "Los productos por unidad solo aceptan cantidades enteras"
  }
  if (unit === "kg" && Math.abs(quantity * 1000 - Math.round(quantity * 1000)) > 1e-6) {
    return "Solo se permiten hasta 3 decimales para productos por kg"
  }
  return null
}

export function isValidCashMethod(value: unknown): value is "Efectivo" | "Transferencia" {
  return typeof value === "string" && (CASH_METHODS as readonly string[]).includes(value)
}

/** Monto abonado válido en pago mixto: mayor a 0 y menor al total. */
export function mixedPaidError(amount: number, total: number): string | null {
  if (!Number.isFinite(amount)) return "Ingresa un monto abonado válido"
  if (amount <= 0) return "El monto abonado debe ser mayor a 0"
  if (roundMoney(amount) >= roundMoney(total)) {
    return "El monto abonado debe ser menor al total para dejar un saldo fiado"
  }
  return null
}

export function creditLimitError(
  customer: Customer,
  currentDebt: number,
  newCredit: number
): string | null {
  const resultingDebt = roundMoney(currentDebt + newCredit)
  if (resultingDebt <= customer.creditLimit) return null
  const available = roundMoney(Math.max(0, customer.creditLimit - currentDebt))
  return `El cliente supera su cupo de crédito. Cupo: ${formatCurrency(customer.creditLimit)} · Deuda actual: ${formatCurrency(currentDebt)} · Disponible: ${formatCurrency(available)}`
}

/** Precio con descuento/recargo no aplica: la venta usa el precio de lista. */
export function catalogPrice(product: Product): number {
  return roundMoney(product.price)
}

export function stockAvailabilityLabel(available: number, unit: SaleUnit): string {
  return formatQuantity(roundQuantity(available), unit)
}

/** Cantidades de una venta agrupadas por producto (para restaurar stock). */
export function quantitiesByProduct(sale: Sale | undefined | null): Map<string, number> {
  const map = new Map<string, number>()
  if (!sale) return map
  for (const item of sale.items) {
    map.set(item.productId, roundQuantity((map.get(item.productId) ?? 0) + item.quantity))
  }
  return map
}

export type SaleValidationContext = Pick<StocklyState, "products" | "customers" | "sales" | "payments">

export type ValidatedSale = {
  items: Array<{ product: Product; quantity: number }>
  total: number
  paymentMethod: SaleInput["paymentMethod"]
  customerId: string | null
  amountPaid: number
  paidMethod: "Efectivo" | "Transferencia" | null
}

/**
 * Valida una venta completa contra el estado actual (stock, cliente, cupo).
 * `originalSale` se usa al editar: su stock vendido vuelve a estar disponible
 * y su saldo a crédito no cuenta dos veces en el cupo del cliente.
 */
export function validateSaleInput(
  state: SaleValidationContext,
  input: SaleInput,
  originalSale?: Sale | null
): { ok: true; value: ValidatedSale } | { ok: false; error: string; creditLimitExceeded?: boolean } {
  if (!input.items || input.items.length === 0) {
    return { ok: false, error: "Agrega al menos un producto a la venta" }
  }

  const restored = quantitiesByProduct(originalSale)
  const merged = new Map<string, number>()
  for (const item of input.items) {
    const quantity = Number(item.quantity)
    if (!Number.isFinite(quantity)) {
      return { ok: false, error: "Ingresa una cantidad válida" }
    }
    merged.set(item.productId, roundQuantity((merged.get(item.productId) ?? 0) + quantity))
  }

  const resolved: Array<{ product: Product; quantity: number }> = []
  let total = 0

  for (const [productId, quantity] of merged) {
    const product = state.products.find((candidate) => candidate.id === productId)
    if (!product) {
      return { ok: false, error: "Uno de los productos ya no existe en el inventario" }
    }
    const qtyError = quantityValueError(quantity, product.unit)
    if (qtyError) return { ok: false, error: `${product.name}: ${qtyError}` }

    const available = roundQuantity(product.stock + (restored.get(productId) ?? 0))
    if (quantity > available) {
      return {
        ok: false,
        error: `${product.name}: stock insuficiente. Disponible: ${stockAvailabilityLabel(available, product.unit)}`,
      }
    }

    const price = catalogPrice(product)
    total = roundMoney(total + roundMoney(quantity * price))
    resolved.push({ product, quantity })
  }

  const paymentMethod = input.paymentMethod
  const customerId = input.customerId ?? null
  let amountPaid = total
  let paidMethod: ValidatedSale["paidMethod"] = null

  if (paymentMethod === "Efectivo" || paymentMethod === "Transferencia") {
    amountPaid = total
  } else {
    const customer = state.customers.find((candidate) => candidate.id === customerId)
    if (!customer) {
      return {
        ok: false,
        error:
          paymentMethod === "Fiado"
            ? "Selecciona un cliente para registrar la venta fiada"
            : "Selecciona un cliente para el pago mixto",
      }
    }

    let credit = total
    if (paymentMethod === "Fiado") {
      amountPaid = 0
    } else {
      if (!isValidCashMethod(input.paidMethod)) {
        return { ok: false, error: "Selecciona el método del abono (Efectivo o Transferencia)" }
      }
      paidMethod = input.paidMethod
      const paid = Number(input.amountPaid)
      const paidError = mixedPaidError(paid, total)
      if (paidError) return { ok: false, error: paidError }
      amountPaid = roundMoney(paid)
      credit = roundMoney(total - amountPaid)
    }

    const currentDebt = customerDebt(state, customer.id, originalSale?.id ?? null)
    const limitError = creditLimitError(customer, currentDebt, credit)
    if (limitError && !input.forceCredit) {
      return { ok: false, error: limitError, creditLimitExceeded: true }
    }
  }

  return {
    ok: true,
    value: {
      items: resolved,
      total,
      paymentMethod,
      customerId: paymentMethod === "Fiado" || paymentMethod === "Mixto" ? customerId : null,
      amountPaid,
      paidMethod,
    },
  }
}

export function saleNumberLabel(number: number): string {
  return `V-${String(number).padStart(6, "0")}`
}

export function customerAvailableCredit(
  state: Pick<StocklyState, "sales" | "payments">,
  customer: Customer
): number {
  return roundMoney(Math.max(0, customer.creditLimit - customerDebt(state, customer.id)))
}

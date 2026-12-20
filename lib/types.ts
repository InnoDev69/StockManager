export type SaleUnit = "unit" | "kg"

export const PAYMENT_METHODS = ["Efectivo", "Transferencia", "Fiado", "Mixto"] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

export const CASH_METHODS = ["Efectivo", "Transferencia"] as const
export type CashMethod = (typeof CASH_METHODS)[number]

export interface Product {
  id: string
  name: string
  description: string
  barcode: string
  category: string
  price: number
  cost: number | null
  unit: SaleUnit
  stock: number
  minStock: number
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface ProductInput {
  name: string
  description: string
  barcode: string
  category: string
  price: number
  cost: number | null
  unit: SaleUnit
  stock: number
  minStock: number
}

export interface SaleItem {
  productId: string
  name: string
  unit: SaleUnit
  quantity: number
  unitPrice: number
}

export interface Sale {
  id: string
  number: number
  date: string
  items: SaleItem[]
  paymentMethod: PaymentMethod
  customerId: string | null
  /** Total cobrado en el momento de la venta. En Fiado es 0. */
  amountPaid: number
  /** Método con el que se cobró la parte pagada (solo Mixto). */
  paidMethod: CashMethod | null
  total: number
  vendor: string
  note: string
}

export interface SaleInputItem {
  productId: string
  quantity: number
}

export interface SaleInput {
  items: SaleInputItem[]
  paymentMethod: PaymentMethod
  customerId?: string | null
  /** Monto abonado en Mixto. Se ignora en los demás métodos. */
  amountPaid?: number | null
  paidMethod?: CashMethod | null
  forceCredit?: boolean
  note?: string
}

export type SaleResult =
  | { ok: true; sale: Sale }
  | { ok: false; error: string; creditLimitExceeded?: boolean }

export interface Customer {
  id: string
  name: string
  phone: string
  creditLimit: number
  createdAt: string
}

export interface CustomerPayment {
  id: string
  customerId: string
  date: string
  amount: number
  method: CashMethod
  note: string
}

export type MovementType = "entrada" | "salida" | "ajuste" | "venta" | "edicion"

export interface StockMovement {
  id: string
  productId: string
  date: string
  type: MovementType
  /** Delta aplicado al stock (positivo entra, negativo sale). */
  quantity: number
  reason: string
  saleId: string | null
}

export interface Settings {
  businessName: string
  defaultMinStock: number
}

export interface MockUser {
  name: string
  role: string
  initials: string
}

export interface StocklyState {
  version: number
  products: Product[]
  sales: Sale[]
  customers: Customer[]
  payments: CustomerPayment[]
  movements: StockMovement[]
  settings: Settings
  nextSaleNumber: number
}

export const PRODUCT_CATEGORIES = [
  "Lácteos",
  "Panadería",
  "Despensa",
  "Frutas y verduras",
  "Carnes",
  "Bebidas",
  "Aseo",
  "Snacks",
] as const

export const MOCK_USER: MockUser = {
  name: "Valentina Ríos",
  role: "Administradora",
  initials: "VR",
}

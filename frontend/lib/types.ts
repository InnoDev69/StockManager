export type SaleUnit = "unit" | "kg";

export type PaymentMethod = "Efectivo" | "Transferencia" | "Fiado" | "Mixto";

export type ProductViewMode = "all" | "in_stock" | "low_stock" | "out_of_stock";

export interface Product {
  id: number;
  barcode: string;
  name: string;
  description: string;
  stock: number;
  min_stock: number;
  price: number;
  status: number;
  expiration_date: string | null;
  created_at: string;
  updated_at: string;
  track_stock: boolean;
  allow_custom_price: boolean;
  sale_unit: SaleUnit;
}

export interface ProductInput {
  name: string;
  description: string;
  barcode: string;
  price: number;
  stock: number;
  min_stock: number;
  sale_unit: SaleUnit;
  expiration_date: string | null;
}

export interface ProductQuery {
  search?: string;
  view_mode?: ProductViewMode;
  sort?: "name" | "stock" | "price";
  order?: "asc" | "desc";
  page?: number;
  limit?: number;
}

export interface Paginated<T> {
  data: T[];
  total: number;
  page: number;
  pages: number;
  limit: number;
}

export interface Customer {
  id: number;
  name: string;
  phone: string | null;
  credit_limit: number | null;
  status: number;
  balance: number;
}

export interface CustomerInput {
  name: string;
  phone?: string | null;
  credit_limit?: number | null;
}

export type UpdateCustomerInput = CustomerInput;

export interface CustomerPayment {
  id: number;
  customer_id: number;
  date: string;
  amount: number;
  note: string | null;
}

export type CustomerHistoryEntry =
  | {
      id: string;
      type: "purchase";
      date: string;
      sale_id: number;
      amount: number;
      pending: number;
      payment_method: PaymentMethod;
      items: SaleItem[];
    }
  | {
      id: string;
      type: "payment";
      date: string;
      amount: number;
      note: string | null;
    };

export interface CustomerHistory {
  customer: Customer;
  entries: CustomerHistoryEntry[];
  totals: {
    purchases: number;
    payments: number;
    balance: number;
  };
}

export interface StockAdjustmentInput {
  product_id: number;
  delta: number;
}

export interface SaleItem {
  item_id: number;
  name: string;
  quantity: number;
  price: number;
  sale_unit: SaleUnit;
  subtotal: number;
}

export interface Sale {
  id: number;
  date: string;
  vendedor: string;
  vendor_id: number;
  payment_method: PaymentMethod;
  customer_id: number | null;
  customer_name: string | null;
  amount_paid: number | null;
  pending: number;
  products: SaleItem[];
  total_quantity: number;
  total: number;
}

export interface SaleQuery {
  from?: string;
  to?: string;
  product?: string;
  page?: number;
  limit?: number;
}

export interface SaleInputItem {
  item_id: number;
  quantity: number;
  price?: number;
}

export interface SaleInput {
  items: SaleInputItem[];
  payment_method: PaymentMethod;
  customer_id?: number | null;
  amount_paid?: number | null;
}

export interface CreateSaleResult {
  ok: boolean;
  sale_id: number;
  total: number;
  items?: SaleItem[];
  sale?: Sale;
}

export interface Profile {
  id: number;
  username: string;
  name: string;
  email: string;
  role: string;
}

export interface UpdateProfileInput {
  email: string;
}

export interface ChangePasswordInput {
  current_password: string;
  new_password: string;
  confirm_password: string;
}

export interface BasicResult {
  ok: boolean;
  message?: string;
}

export type NotificationSeverity = "low" | "out";

export interface StockNotification {
  id: number;
  product_id: number;
  product_name: string;
  unit: SaleUnit;
  severity: NotificationSeverity;
  status: "active" | "resolved";
  read: boolean;
  stock: number;
  min_stock: number;
  triggered_at: string;
  resolved_at: string | null;
  recovered: boolean;
  times_triggered: number;
}

export interface CsvImportError {
  row: number;
  message: string;
}

export interface CsvImportResult {
  ok: boolean;
  total: number;
  imported: number;
  skipped: number;
  errors: CsvImportError[];
}

export type UserRole = "Administrador" | "Operador";

export type UserStatus = 0 | 1;

export interface AppUser {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  created_at: string;
}

export interface UserInput {
  username: string;
  email: string;
  password?: string;
  role: UserRole;
  status?: UserStatus;
}

export interface PendingRegistration {
  id: number;
  username: string;
  email: string;
  created_at: string;
}

export interface RegistrationInput {
  username: string;
  email: string;
  password: string;
  confirm_password: string;
}

export interface LoginInput {
  username: string;
  password: string;
}

export interface LoginResult {
  ok: boolean;
  user: AppUser;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  items: string[];
}

export interface LicenseInfo {
  app_version: string;
  status: "demo" | "activa";
  key: string | null;
  plan: string;
}

export interface UpdateCheckResult {
  current_version: string;
  latest_version: string | null;
  update_available: boolean;
  message: string;
  checked_at: string;
}

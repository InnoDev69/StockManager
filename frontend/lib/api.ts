import { ApiError } from "@/lib/api-error";
import { nextGeneratedBarcode } from "@/lib/barcode";
import { round3 } from "@/lib/format";
import * as mockDb from "@/lib/mock-db";
import type {
  BasicResult,
  ChangePasswordInput,
  CreateSaleResult,
  CsvImportResult,
  Customer,
  CustomerHistory,
  CustomerInput,
  Paginated,
  Product,
  ProductInput,
  ProductQuery,
  Profile,
  Sale,
  SaleInput,
  SaleQuery,
  StockNotification,
  UpdateCustomerInput,
  UpdateProfileInput,
} from "@/lib/types";

export * from "@/lib/types";
export { ApiError, getApiErrorMessage } from "@/lib/api-error";

/**
 * Adapter único entre la UI y el backend.
 * Con USE_MOCK = true todo se resuelve contra localStorage para que la demo
 * funcione sin Flask. Con USE_MOCK = false se llama al backend REST real.
 */
export const USE_MOCK = true;
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

let dataVersion = 0;
const listeners = new Set<() => void>();

export function subscribeToDataVersion(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getDataVersion(): number {
  return dataVersion;
}

function notifyDataChanged(): void {
  dataVersion += 1;
  listeners.forEach((listener) => listener());
}

function endpoint(path: string): string {
  const base = API_BASE_URL.replace(/\/$/, "");
  return `${base}${path}`;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(endpoint(path), {
      ...init,
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError("No se pudo conectar con el servidor. Intentá nuevamente.");
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const record = payload as Record<string, unknown> | null;
    const message =
      record && typeof record.error === "string"
        ? record.error
        : "Ocurrió un error al comunicarse con el servidor.";
    const code = record && typeof record.code === "string" ? record.code : undefined;
    throw new ApiError(message, response.status, code);
  }

  return payload as T;
}

function jsonBody(value: unknown): string {
  return JSON.stringify(value);
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

export async function listProducts(query: ProductQuery = {}): Promise<Paginated<Product>> {
  if (USE_MOCK) return mockDb.listProducts(query);
  return request<Paginated<Product>>(
    `/api/products${buildQuery({
      search: query.search,
      view_mode: query.view_mode,
      sort: query.sort,
      order: query.order,
      page: query.page,
      limit: query.limit,
    })}`,
  );
}

export async function getProduct(id: number): Promise<Product> {
  if (USE_MOCK) return mockDb.getProduct(id);
  return request<Product>(`/api/products/${id}`);
}

function productToInput(product: Product): ProductInput {
  return {
    name: product.name,
    description: product.description,
    barcode: product.barcode,
    price: product.price,
    stock: product.stock,
    min_stock: product.min_stock,
    sale_unit: product.sale_unit,
    expiration_date: product.expiration_date,
  };
}

export async function getProductByBarcode(barcode: string): Promise<Product | null> {
  const code = barcode.trim();
  if (!code) return null;
  if (USE_MOCK) return mockDb.getProductByBarcode(code);
  const list = await listProducts({ search: code, limit: 50 });
  const lower = code.toLowerCase();
  return (
    list.data.find((product) => product.barcode.trim().toLowerCase() === lower) ??
    null
  );
}

export async function previewNextBarcode(): Promise<string> {
  if (USE_MOCK) return mockDb.previewNextBarcode();
  const list = await listProducts({ limit: 250 });
  return nextGeneratedBarcode(list.data.map((product) => product.barcode));
}

export async function updateProductBarcode(
  id: number,
  barcode: string,
): Promise<Product> {
  if (USE_MOCK) {
    const product = mockDb.updateProductBarcode(id, barcode);
    notifyDataChanged();
    return product;
  }
  const current = await getProduct(id);
  const trimmed = barcode.trim();
  return updateProduct(id, {
    ...productToInput(current),
    barcode: trimmed || current.barcode,
  });
}

export async function adjustProductStock(
  productId: number,
  delta: number,
): Promise<Product> {
  if (USE_MOCK) {
    const product = mockDb.adjustProductStock(productId, delta);
    notifyDataChanged();
    return product;
  }
  const current = await getProduct(productId);
  const nextStock = round3(current.stock + delta);
  if (nextStock < -0.0000001) {
    throw new ApiError("El stock no puede quedar negativo.");
  }
  return updateProduct(productId, {
    ...productToInput(current),
    stock: Math.max(0, nextStock),
  });
}

export async function createProduct(input: ProductInput): Promise<Product> {
  if (USE_MOCK) {
    const product = mockDb.createProduct(input);
    notifyDataChanged();
    return product;
  }
  await request<BasicResult>("/api/products", {
    method: "POST",
    body: jsonBody(input),
  });
  const lookup = input.barcode.trim() || input.name.trim();
  const list = await request<Paginated<Product>>(
    `/api/products${buildQuery({ search: lookup, limit: 10 })}`,
  );
  const created = list.data.find(
    (p) => p.name === input.name && (!input.barcode.trim() || p.barcode === input.barcode.trim()),
  );
  if (!created) {
    throw new ApiError("El producto se creó, pero no se pudo recuperar su detalle.");
  }
  notifyDataChanged();
  return created;
}

export async function updateProduct(id: number, input: ProductInput): Promise<Product> {
  if (USE_MOCK) {
    const product = mockDb.updateProduct(id, input);
    notifyDataChanged();
    return product;
  }
  await request<BasicResult>(`/api/products/${id}`, {
    method: "PUT",
    body: jsonBody(input),
  });
  notifyDataChanged();
  return request<Product>(`/api/products/${id}`);
}

export async function listSales(query: SaleQuery = {}): Promise<Paginated<Sale>> {
  if (USE_MOCK) return mockDb.listSales(query);
  return request<Paginated<Sale>>(
    `/api/sales${buildQuery({
      from: query.from,
      to: query.to,
      product: query.product,
      page: query.page,
      limit: query.limit,
    })}`,
  );
}

export async function getSale(id: number): Promise<Sale> {
  if (USE_MOCK) return mockDb.getSale(id);
  return request<Sale>(`/api/sales/${id}`);
}

export async function createSale(input: SaleInput): Promise<CreateSaleResult> {
  if (USE_MOCK) {
    const result = mockDb.createSale(input);
    notifyDataChanged();
    return result;
  }
  const result = await request<CreateSaleResult>("/api/sales/bulk", {
    method: "POST",
    body: jsonBody(input),
  });
  notifyDataChanged();
  return result;
}

export async function updateSale(id: number, input: SaleInput): Promise<Sale> {
  if (USE_MOCK) {
    const sale = mockDb.updateSale(id, input);
    notifyDataChanged();
    return sale;
  }
  const result = await request<Sale | { ok?: boolean; sale?: Sale }>(`/api/sales/${id}`, {
    method: "PUT",
    body: jsonBody(input),
  });
  notifyDataChanged();
  if (result && typeof result === "object" && "sale" in result && result.sale) {
    return result.sale;
  }
  return result as Sale;
}

export async function listCustomers(search?: string): Promise<{ data: Customer[] }> {
  if (USE_MOCK) return mockDb.listCustomers(search);
  return request<{ data: Customer[] }>(`/api/customers${buildQuery({ q: search })}`);
}

export async function createCustomer(
  input: CustomerInput,
): Promise<{ ok: true; customer_id: number }> {
  if (USE_MOCK) {
    const result = mockDb.createCustomer(input);
    notifyDataChanged();
    return result;
  }
  const result = await request<{ ok: true; customer_id: number }>("/api/customers", {
    method: "POST",
    body: jsonBody(input),
  });
  notifyDataChanged();
  return result;
}

export async function updateCustomer(
  id: number,
  input: UpdateCustomerInput,
): Promise<Customer> {
  if (USE_MOCK) {
    const customer = mockDb.updateCustomer(id, input);
    notifyDataChanged();
    return customer;
  }
  const result = await request<Customer | { customer?: Customer }>(
    `/api/customers/${id}`,
    {
      method: "PUT",
      body: jsonBody(input),
    },
  );
  notifyDataChanged();
  if (result && typeof result === "object" && "customer" in result && result.customer) {
    return result.customer;
  }
  if (result && typeof result === "object" && "id" in result) {
    return result as Customer;
  }
  const list = await listCustomers();
  const updated = list.data.find((customer) => customer.id === id);
  if (!updated) {
    throw new ApiError(
      "El cliente se actualizó, pero no se pudo recuperar su detalle.",
    );
  }
  return updated;
}

export async function getCustomerHistory(
  customerId: number,
): Promise<CustomerHistory> {
  if (USE_MOCK) return mockDb.getCustomerHistory(customerId);
  return request<CustomerHistory>(`/api/customers/${customerId}/history`);
}

export async function registerCustomerPayment(
  customerId: number,
  amount: number,
  note?: string,
): Promise<BasicResult> {
  if (USE_MOCK) {
    const result = mockDb.registerCustomerPayment(customerId, amount, note);
    notifyDataChanged();
    return result;
  }
  const result = await request<BasicResult>(`/api/customers/${customerId}/payments`, {
    method: "POST",
    body: jsonBody({ amount, note }),
  });
  notifyDataChanged();
  return result;
}

export async function getProfile(): Promise<Profile> {
  if (USE_MOCK) return mockDb.getProfile();
  return request<Profile>("/api/settings/profile");
}

export async function updateProfile(input: UpdateProfileInput): Promise<BasicResult> {
  if (USE_MOCK) {
    const result = mockDb.updateProfile(input);
    notifyDataChanged();
    return result;
  }
  const result = await request<BasicResult>("/api/settings/profile", {
    method: "PUT",
    body: jsonBody(input),
  });
  notifyDataChanged();
  return result;
}

export async function changePassword(input: ChangePasswordInput): Promise<BasicResult> {
  if (USE_MOCK) return mockDb.changePassword(input);
  return request<BasicResult>("/api/settings/password", {
    method: "PUT",
    body: jsonBody(input),
  });
}

export async function listNotifications(): Promise<{ data: StockNotification[] }> {
  if (USE_MOCK) return mockDb.listNotifications();
  return request<{ data: StockNotification[] }>("/api/notifications");
}

export async function markNotificationRead(
  id: number,
  read: boolean,
): Promise<StockNotification> {
  if (USE_MOCK) {
    const notification = mockDb.markNotificationRead(id, read);
    notifyDataChanged();
    return notification;
  }
  const result = await request<StockNotification>(`/api/notifications/${id}/read`, {
    method: "PUT",
    body: jsonBody({ read }),
  });
  notifyDataChanged();
  return result;
}

export async function markAllNotificationsRead(): Promise<BasicResult> {
  if (USE_MOCK) {
    const result = mockDb.markAllNotificationsRead();
    notifyDataChanged();
    return result;
  }
  const result = await request<BasicResult>("/api/notifications/read-all", {
    method: "PUT",
  });
  notifyDataChanged();
  return result;
}

export async function resolveNotification(id: number): Promise<StockNotification> {
  if (USE_MOCK) {
    const notification = mockDb.resolveNotification(id);
    notifyDataChanged();
    return notification;
  }
  const result = await request<StockNotification>(`/api/notifications/${id}/resolve`, {
    method: "PUT",
  });
  notifyDataChanged();
  return result;
}

export async function exportProductsCsv(): Promise<string> {
  if (USE_MOCK) return mockDb.exportProductsCsv();
  let response: Response;
  try {
    response = await fetch(endpoint("/api/products/export"), {
      credentials: "same-origin",
      headers: { Accept: "text/csv" },
    });
  } catch {
    throw new ApiError("No se pudo conectar con el servidor. Intentá nuevamente.");
  }
  if (!response.ok) {
    throw new ApiError("No se pudo exportar el inventario.");
  }
  return response.text();
}

export async function importProductsCsv(csvText: string): Promise<CsvImportResult> {
  if (USE_MOCK) {
    const result = mockDb.importProductsCsv(csvText);
    if (result.imported > 0) notifyDataChanged();
    return result;
  }
  const result = await request<CsvImportResult>("/api/products/import", {
    method: "POST",
    body: jsonBody({ csv: csvText }),
  });
  notifyDataChanged();
  return result;
}

export async function resetDemoData(): Promise<void> {
  if (!USE_MOCK) {
    throw new ApiError("El restablecimiento solo está disponible en el modo demo.");
  }
  mockDb.resetMockData();
  notifyDataChanged();
}

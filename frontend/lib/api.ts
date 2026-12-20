import { ApiError } from "@/lib/api-error";
import * as mockDb from "@/lib/mock-db";
import type {
  BasicResult,
  ChangePasswordInput,
  CreateSaleResult,
  Customer,
  CustomerInput,
  Paginated,
  Product,
  ProductInput,
  ProductQuery,
  Profile,
  Sale,
  SaleInput,
  SaleQuery,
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

export async function resetDemoData(): Promise<void> {
  if (!USE_MOCK) {
    throw new ApiError("El restablecimiento solo está disponible en el modo demo.");
  }
  mockDb.resetMockData();
  notifyDataChanged();
}

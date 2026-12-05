/**
 * Data shapes for the admin panel. Everything is client-side and persisted in
 * localStorage (the site is a static export with no backend), so these are the
 * whole "schema".
 */

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "shipped"
  | "delivered"
  | "cancelled";

export type Channel = "whatsapp" | "instagram" | "store";

export type OrderItem = {
  slug: string;
  /** Copied at order time so the order still reads right if the product is renamed or deleted. */
  name: string;
  size: number;
  qty: number;
  /** Unit price in IQD at order time. */
  price: number;
};

export type OrderLocation = {
  lat: number;
  lng: number;
  city?: string;
  address?: string;
  /** Optional landmark or delivery note pinned with the coordinates. */
  label?: string;
};

export type Order = {
  id: string;
  /** Human-facing sequential number, shown as #1001. */
  number: number;
  customerId: string;
  items: OrderItem[];
  status: OrderStatus;
  channel: Channel;
  deliveryFee: number;
  discount: number;
  note: string;
  /** Delivery or pickup coordinates shown on the order map. */
  location?: OrderLocation;
  createdAt: string;
};

export type Customer = {
  id: string;
  name: string;
  phone: string;
  city: string;
  address: string;
  note: string;
  vip: boolean;
  createdAt: string;
};

export type ReturnKind = "return" | "exchange";
export type ReturnStatus = "requested" | "approved" | "completed" | "rejected";
export type ReturnReason =
  | "size"
  | "defect"
  | "changed-mind"
  | "wrong-item"
  | "other";

export type ReturnRequest = {
  id: string;
  orderId: string;
  type: ReturnKind;
  slug: string;
  size: number;
  /** Exchanges only: the size the customer is swapping to. */
  newSize?: number;
  reason: ReturnReason;
  status: ReturnStatus;
  /** Returns only: amount refunded in IQD. */
  refund: number;
  note: string;
  createdAt: string;
};

export const modules = [
  "products",
  "stock",
  "sale",
  "orders",
  "analytics",
  "customers",
  "returns",
  "staff",
  "permissions",
  "activity",
] as const;
export type Module = (typeof modules)[number];

export const actions = ["view", "create", "edit", "delete"] as const;
export type Action = (typeof actions)[number];

/**
 * The actions that make sense for a module: analytics is read-only, and the
 * activity log can only be read or cleared (nobody edits history).
 */
export function moduleActions(module: Module): readonly Action[] {
  if (module === "analytics") return ["view"];
  if (module === "activity") return ["view", "delete"];
  return actions;
}

export type ActivityAction =
  | "create"
  | "update"
  | "delete"
  | "status"
  | "void"
  | "stock";

/** One line of the activity log: who did what to which record, and when. */
export type ActivityEntry = {
  id: string;
  createdAt: string;
  staffId: string;
  /** Copied at log time so the line still reads right if the member is removed. */
  staffName: string;
  module: Module;
  action: ActivityAction;
  /** Human-facing name of the record: "#1023", "Nike SB Dunk Low", "#S-1004"… */
  target: string;
  /** Id (or slug) of the record, used to link back to it. */
  targetId?: string;
  /** Status changes: the raw status keys, translated when displayed. Stock: old and new pairs. */
  from?: string;
  to?: string;
  /** Stock changes: the branch the pairs moved in. */
  branchId?: string;
  note?: string;
};

export type Role = {
  id: string;
  name: string;
  description: string;
  /** The owner role cannot be edited or deleted, so nobody can lock the shop out. */
  locked?: boolean;
  permissions: Partial<Record<Module, Action[]>>;
};

export type Staff = {
  id: string;
  name: string;
  phone: string;
  email: string;
  roleId: string;
  branch: string;
  active: boolean;
  joinedAt: string;
};

export type StockReason =
  | "restock"
  | "sale"
  | "return"
  | "damage"
  | "correction";

export type StockMovement = {
  id: string;
  slug: string;
  size: number;
  /** Branch id (e.g. "ashti", "bazaar") when scoped to a branch. */
  branchId?: string;
  /** Signed change in pairs: +6 restock, -1 sale. */
  delta: number;
  reason: StockReason;
  note: string;
  createdAt: string;
};

export type PaymentMethod = "cash" | "card" | "transfer";
export type SaleStatus = "completed" | "voided";

export type SaleItem = {
  slug: string;
  code: string;
  name: string;
  image?: string;
  size: number;
  qty: number;
  /** Standard catalogue unit price at sale time (IQD). */
  catalogPrice: number;
  /** Actual unit price charged (IQD), customizable by the admin. */
  unitPrice: number;
};

export type Sale = {
  id: string;
  /** Sequential human-facing sale number, shown as #S-1001. */
  number: number;
  branchId: string;
  branchName: string;
  staffId: string;
  staffName: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  paymentMethod: PaymentMethod;
  items: SaleItem[];
  /** Extra flat sale-level discount in IQD. */
  discount: number;
  status: SaleStatus;
  note: string;
  createdAt: string;
};

export function saleCatalogSubtotal(sale: Pick<Sale, "items">) {
  return sale.items.reduce((sum, item) => sum + item.catalogPrice * item.qty, 0);
}

export function saleSubtotal(sale: Pick<Sale, "items">) {
  return sale.items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
}

export function saleTotal(sale: Pick<Sale, "items" | "discount">) {
  return Math.max(0, saleSubtotal(sale) - sale.discount);
}

export function salePairs(sale: Pick<Sale, "items">) {
  return sale.items.reduce((sum, item) => sum + item.qty, 0);
}

export function saleHasCustomPrice(sale: Pick<Sale, "items">) {
  return sale.items.some((item) => item.unitPrice !== item.catalogPrice);
}

export function orderSubtotal(order: Pick<Order, "items">) {
  return order.items.reduce((sum, item) => sum + item.price * item.qty, 0);
}

export function orderTotal(order: Order) {
  return Math.max(0, orderSubtotal(order) + order.deliveryFee - order.discount);
}

export function orderPairs(order: Pick<Order, "items">) {
  return order.items.reduce((sum, item) => sum + item.qty, 0);
}

/** Collision-resistant enough for one browser's localStorage. */
export function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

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
  "orders",
  "analytics",
  "customers",
  "returns",
  "staff",
  "permissions",
] as const;
export type Module = (typeof modules)[number];

export const actions = ["view", "create", "edit", "delete"] as const;
export type Action = (typeof actions)[number];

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
  /** Signed change in pairs: +6 restock, -1 sale. */
  delta: number;
  reason: StockReason;
  note: string;
  createdAt: string;
};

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

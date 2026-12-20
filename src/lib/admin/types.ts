import type { ProductColor } from "@/data/products";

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

/** `website` orders are placed by shoppers through the storefront checkout. */
export type Channel = "whatsapp" | "instagram" | "store" | "website";

export type OrderItem = {
  slug: string;
  /** Copied at order time so the order still reads right if the product is renamed or deleted. */
  name: string;
  size: number;
  /** For products stocked in colors. Copied at order time, like the name. */
  color?: ProductColor;
  qty: number;
  /** Unit price in IQD at order time. */
  price: number;
  /** Set when a discount (Admin → Discounts) priced this line. */
  discountId?: string;
  /** Copied at order time, like the name. */
  discountName?: string;
  /** The product's price before the discount (IQD). */
  listPrice?: number;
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
  /** How the order is paid; older orders have none. */
  paymentMethod?: PaymentMethod;
  /** Set when `paymentMethod === "bank"`. */
  bankProvider?: BankProvider;
  /** Google account email of the shopper who placed it on the website, if any. */
  accountEmail?: string;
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
  /** The order the pairs came from; empty for an in-store sale return. */
  orderId: string;
  /** Set when the pairs came from an in-store sale (POS) instead of an order. */
  saleId?: string;
  type: ReturnKind;
  slug: string;
  size: number;
  /** Color of the returned pair, for products stocked in colors. */
  color?: ProductColor;
  /** Pairs returned from the order line (1 when missing, for older requests). */
  qty?: number;
  /** Exchanges only: the size the customer is swapping to. */
  newSize?: number;
  /** Exchanges only: the color of the replacement pair. */
  newColor?: ProductColor;
  /** Exchanges only: the product swapped to, when it isn't the returned one. */
  newSlug?: string;
  /** Exchanges only: the replacement's name, copied like an order line's. */
  newName?: string;
  /** Exchanges only: the replacement's unit price (IQD), to work out the difference. */
  newPrice?: number;
  /** Exchanges only: what the customer pays (> 0) or gets back (< 0) for the swap. */
  priceDiff?: number;
  reason: ReturnReason;
  status: ReturnStatus;
  /**
   * Set when editing the order took these pairs off its line, so the line no
   * longer counts them and they mustn't be subtracted from it again.
   */
  offOrder?: boolean;
  /** Returns only: amount refunded in IQD. */
  refund: number;
  note: string;
  createdAt: string;
};

export const modules = [
  "products",
  "stock",
  "brands",
  "categories",
  "discounts",
  "sale",
  "orders",
  "customers",
  "analytics",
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
  note?: string;
  /** Field-by-field edits of an update, shown in the product's log dialog. */
  changes?: ActivityChange[];
};

/** One edited field: its key (e.g. "price") and the old and new values as display text. */
export type ActivityChange = { field: string; from: string; to: string };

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
  /** Set when the product is stocked in colors. */
  color?: ProductColor;
  /** Signed change in pairs: +6 restock, -1 sale. */
  delta: number;
  reason: StockReason;
  note: string;
  createdAt: string;
  /** Who made the change in the panel; missing for storefront orders and older lines. */
  staffName?: string;
  /** Pairs of this size (and color) on hand before and after the change. */
  before?: number;
  after?: number;
};

export const BANK_PROVIDERS = ["fib", "qi", "nasspay", "fastpay"] as const;
export type BankProvider = (typeof BANK_PROVIDERS)[number];

export const BANK_PROVIDER_LABELS: Record<BankProvider, string> = {
  fib: "FIB",
  qi: "QI",
  nasspay: "NassPay",
  fastpay: "FastPay",
};

export type PaymentMethod = "cash" | "bank" | "card" | "transfer";
export type SaleStatus = "completed" | "voided";

export function formatSalePayment(
  sale: Pick<Sale, "paymentMethod" | "bankProvider">,
  payments: Record<PaymentMethod, string>,
): string {
  const base = payments[sale.paymentMethod] ?? sale.paymentMethod;
  if (sale.paymentMethod === "bank" && sale.bankProvider) {
    return `${base} · ${BANK_PROVIDER_LABELS[sale.bankProvider]}`;
  }
  return base;
}

export type SaleItem = {
  slug: string;
  code: string;
  name: string;
  image?: string;
  size: number;
  /** For products stocked in colors. */
  color?: ProductColor;
  qty: number;
  /** Standard unit price at sale time (IQD): the catalogue price, less any discount that applied. */
  catalogPrice: number;
  /** Actual unit price charged (IQD), customizable by the admin. */
  unitPrice: number;
  /** Set when a discount (Admin → Discounts) priced this line. */
  discountId?: string;
  /** Copied at sale time, like the name. */
  discountName?: string;
  /** The product's price before the discount (IQD). */
  listPrice?: number;
};

export type Sale = {
  id: string;
  /** Sequential human-facing sale number, shown as #S-1001. */
  number: number;
  staffId: string;
  staffName: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  paymentMethod: PaymentMethod;
  /** Set when `paymentMethod === "bank"` (FIB, QI, NassPay, FastPay). */
  bankProvider?: BankProvider;
  items: SaleItem[];
  /** Extra flat sale-level discount in IQD. */
  discount: number;
  status: SaleStatus;
  note: string;
  createdAt: string;
  /** Returns and exchanges made after the sale, oldest first. */
  adjustments?: SaleAdjustment[];
};

/**
 * A change to a completed sale. A return takes pairs off the sale and puts
 * them back on the shelf; an exchange swaps them for another size or color of
 * the same product at the same price. Quantities are never edited directly.
 */
export type SaleAdjustment = {
  id: string;
  type: "return" | "exchange";
  createdAt: string;
  staffName: string;
  /** The pairs that came back. */
  item: SaleItem;
  /** Exchanges only: the pairs that went out instead. */
  newItem?: SaleItem;
  /** Returns only: what the customer gets back (IQD). */
  refund: number;
  /** Why the pairs came back. */
  reason?: ReturnReason;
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

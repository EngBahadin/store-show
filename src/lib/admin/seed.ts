import { ADDITIONAL_LISTINGS, products, type Product } from "@/data/products";
import { colorsOf } from "@/lib/colors";
import {
  discountStatus,
  quote,
  seedDiscounts,
  type DiscountChannel,
} from "@/lib/store/discounts";

import { locationForCustomer, locationForStore } from "./locations";

import {
  BANK_PROVIDERS,
  type ActivityEntry,
  type Channel,
  type Customer,
  type Order,
  type OrderStatus,
  type PaymentMethod,
  type ReturnRequest,
  type Role,
  type Sale,
  type SaleItem,
  type SaleStatus,
  type Staff,
} from "./types";

/**
 * Demo data for a fresh browser. It is generated from a fixed seed rather than
 * Math.random(), so the static build and the browser produce the same records
 * and the first render hydrates cleanly. Replace or clear it from the panel.
 */

function prng(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const rand = prng(20261203);
const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)];

const DAY = 24 * 60 * 60 * 1000;
/** The newest seeded record lands on this day. */
const SEED_END = Date.UTC(2026, 11, 2, 15, 0, 0);

export const seedCustomers: Customer[] = [
  ["Aram Kamal", "0750 112 3344", "Sulaymaniyah", "Salim St, near Bazaar", true],
  ["Shno Rebwar", "0770 223 4455", "Sulaymaniyah", "Raparin, Building 12", false],
  ["Karwan Jalal", "0751 334 5566", "Erbil", "100m Road, Empire", true],
  ["Dilan Hama", "0772 445 6677", "Sulaymaniyah", "Bakhtiari quarter", false],
  ["Hawre Azad", "0750 556 7788", "Halabja", "Main Street", false],
  ["Rozhin Omar", "0771 667 8899", "Sulaymaniyah", "Sarchinar", false],
  ["Ahmed Sabah", "0780 778 9900", "Kirkuk", "Rahimawa", false],
  ["Lana Bakr", "0750 889 0011", "Ranya", "Bazaar Road", true],
  ["Zana Ali", "0773 990 1122", "Sulaymaniyah", "Ashti, Block C", false],
  ["Sara Nawzad", "0751 001 2233", "Duhok", "Malta district", false],
  ["Bawan Fuad", "0770 123 9876", "Sulaymaniyah", "Goizha", false],
  ["Nyan Kawa", "0750 234 8765", "Erbil", "Ankawa", false],
].map(([name, phone, city, address, vip], i) => ({
  id: `cus-${String(i + 1).padStart(3, "0")}`,
  name: name as string,
  phone: phone as string,
  city: city as string,
  address: address as string,
  note: "",
  vip: vip as boolean,
  createdAt: new Date(SEED_END - (120 - i * 6) * DAY).toISOString(),
}));

// Keep the historical demo receipts stable when adding listings to today's catalogue.
const additionalSlugs = new Set(ADDITIONAL_LISTINGS.map((product) => product.slug));
const sellable = products.filter((p) => p.price > 0 && !additionalSlugs.has(p.slug));

/** Takes the product's colors in turn, without touching the random sequence, so every seeded pair has one. */
let colorTurn = 0;
const colorFor = (product: Product) => {
  const colors = colorsOf(product);
  return colors.length > 0 ? { color: colors[colorTurn++ % colors.length] } : {};
};
const channels: Channel[] = ["whatsapp", "whatsapp", "whatsapp", "instagram", "store"];

/** The demo discounts running on a channel at a moment. */
const discountsAt = (iso: string, channel: DiscountChannel) => {
  const at = Date.parse(iso);
  return seedDiscounts.filter((d) => d.channels.includes(channel) && discountStatus(d, at) === "active");
};
const catalogueBySlug = new Map(products.map((p) => [p.slug, p]));

/**
 * Prices a demo line the way the shop would have on that day: with the
 * biggest demo discount running then, recorded on the line.
 */
function discounted(slug: string, size: number, iso: string, channel: DiscountChannel) {
  const product = catalogueBySlug.get(slug);
  if (!product) return null;
  const q = quote(product, size, discountsAt(iso, channel));
  return q.discount
    ? { price: q.price, discountId: q.discount.id, discountName: q.discount.name, listPrice: q.base }
    : null;
}

const pricedOrders: Order[] = Array.from({ length: 42 }, (_, i) => {
  const daysAgo = Math.floor((41 - i) * 2.1 + rand() * 2);
  const lineCount = rand() < 0.75 ? 1 : 2;
  const items = Array.from({ length: lineCount }, () => {
    const product = pick(sellable);
    return {
      slug: product.slug,
      name: product.name,
      size: pick(product.sizes),
      ...colorFor(product),
      qty: rand() < 0.85 ? 1 : 2,
      price: product.price,
    };
  });
  const subtotal = items.reduce((s, it) => s + it.price * it.qty, 0);

  let status: OrderStatus;
  if (daysAgo <= 1) status = pick(["pending", "pending", "confirmed"] as const);
  else if (daysAgo <= 4) status = pick(["confirmed", "shipped", "shipped"] as const);
  else status = rand() < 0.1 ? "cancelled" : "delivered";

  const id = `ord-${1001 + i}`;
  const customer = pick(seedCustomers);
  const channel = pick(channels);
  const location =
    channel === "store"
      ? locationForStore()
      : locationForCustomer(customer, id);

  return {
    id,
    number: 1001 + i,
    customerId: customer.id,
    items,
    status,
    channel,
    deliveryFee: subtotal >= 150000 ? 0 : 5000,
    discount: rand() < 0.15 ? 10000 : 0,
    note: "",
    location,
    createdAt: new Date(SEED_END - daysAgo * DAY - Math.floor(rand() * 8) * 60 * 60 * 1000).toISOString(),
  };
}).reverse();

// Website orders take the online discounts; the others were entered in the panel.
export const seedOrders: Order[] = pricedOrders.map((order) => ({
  ...order,
  items: order.items.map((item) => {
    const d = discounted(item.slug, item.size, order.createdAt, order.channel === "website" ? "website" : "orders");
    return d ? { ...item, ...d } : item;
  }),
}));

const delivered = seedOrders.filter((o) => o.status === "delivered");

export const seedReturns: ReturnRequest[] = [
  { type: "exchange", reason: "size", status: "completed" },
  { type: "return", reason: "defect", status: "approved" },
  { type: "exchange", reason: "size", status: "requested" },
  { type: "return", reason: "changed-mind", status: "rejected" },
].map((r, i) => {
  const order = delivered[i * 3 + 1] ?? delivered[0];
  const item = order.items[0];
  return {
    id: `ret-${String(i + 1).padStart(3, "0")}`,
    orderId: order.id,
    type: r.type as ReturnRequest["type"],
    slug: item.slug,
    size: item.size,
    ...(item.color ? { color: item.color } : {}),
    newSize: r.type === "exchange" ? item.size + 1 : undefined,
    ...(r.type === "exchange" && item.color ? { newColor: item.color } : {}),
    reason: r.reason as ReturnRequest["reason"],
    status: r.status as ReturnRequest["status"],
    refund: r.type === "return" && r.status !== "rejected" ? item.price : 0,
    note: "",
    createdAt: new Date(new Date(order.createdAt).getTime() + 3 * DAY).toISOString(),
  };
});

const all = ["view", "create", "edit", "delete"] as const;

export const seedRoles: Role[] = [
  {
    id: "role-owner",
    name: "Owner",
    description: "Full access to everything, including staff and permissions.",
    locked: true,
    permissions: {
      products: [...all],
      stock: [...all],
      brands: [...all],
      categories: [...all],
      discounts: [...all],
      sale: [...all],
      orders: [...all],
      customers: [...all],
      analytics: ["view"],
      returns: [...all],
      staff: [...all],
      permissions: [...all],
      activity: ["view", "delete"],
    },
  },
  {
    id: "role-manager",
    name: "Store Manager",
    description: "Runs the shop day to day. Cannot change roles.",
    permissions: {
      products: [...all],
      stock: [...all],
      brands: [...all],
      categories: [...all],
      discounts: [...all],
      sale: [...all],
      orders: [...all],
      customers: [...all],
      analytics: ["view"],
      returns: [...all],
      staff: ["view"],
      activity: ["view"],
    },
  },
  {
    id: "role-sales",
    name: "Sales Associate",
    description: "Takes orders and handles customers on the floor and WhatsApp.",
    permissions: {
      products: ["view"],
      stock: ["view", "edit"],
      brands: ["view"],
      categories: ["view"],
      discounts: ["view"],
      sale: ["view", "create", "edit"],
      orders: ["view", "create", "edit"],
      customers: ["view", "create", "edit"],
      returns: ["view", "create"],
    },
  },
];

export const seedStaff: Staff[] = [
  ["Lodestar Owner", "0750 000 0000", "owner@lodestar.iq", "role-owner"],
  ["Hemin Sardar", "0770 111 2222", "hemin@lodestar.iq", "role-manager"],
  ["Shadan Karim", "0751 333 4444", "shadan@lodestar.iq", "role-sales"],
  ["Rebaz Othman", "0772 555 6666", "rebaz@lodestar.iq", "role-sales"],
].map(([name, phone, email, roleId], i) => ({
  id: `stf-${String(i + 1).padStart(3, "0")}`,
  name,
  phone,
  email,
  roleId,
  active: true,
  joinedAt: new Date(SEED_END - (400 - i * 70) * DAY).toISOString(),
}));

const paymentMethods: PaymentMethod[] = ["cash", "cash", "cash", "bank", "bank"];

const rawSales: Sale[] = Array.from({ length: 14 }, (_, i) => {
  const daysAgo = Math.floor((13 - i) * 1.4);
  const cashier = seedStaff[i % seedStaff.length];
  const customer = i % 3 === 0 ? pick(seedCustomers) : null;
  const lineCount = i % 4 === 0 ? 2 : 1;
  const paymentMethod = pick(paymentMethods);

  const items: SaleItem[] = Array.from({ length: lineCount }, () => {
    const product = pick(sellable);
    const availableSizes = product.sizes.filter((s) => !(product.soldOutSizes ?? []).includes(s));
    const size = pick(availableSizes.length > 0 ? availableSizes : product.sizes);
    const customDelta = rand() < 0.35 ? -10000 : 0;
    return {
      slug: product.slug,
      code: product.code,
      name: product.name,
      image: product.image,
      size,
      ...colorFor(product),
      qty: rand() < 0.85 ? 1 : 2,
      catalogPrice: product.price,
      unitPrice: Math.max(10000, product.price + customDelta),
    };
  });

  return {
    id: `sale-${1001 + i}`,
    number: 1001 + i,
    staffId: cashier.id,
    staffName: cashier.name,
    customerId: customer?.id,
    customerName: customer?.name ?? "",
    customerPhone: customer?.phone ?? "",
    paymentMethod,
    ...(paymentMethod === "bank" ? { bankProvider: pick(BANK_PROVIDERS) } : {}),
    items,
    discount: i % 5 === 0 ? 5000 : 0,
    status: (i === 2 ? "voided" : "completed") as SaleStatus,
    note: i === 2 ? "Customer exchanged for another pair" : "",
    createdAt: new Date(
      SEED_END - daysAgo * DAY - Math.floor(rand() * 9) * 60 * 60 * 1000,
    ).toISOString(),
  };
}).reverse();

// The register's discounts lower the catalogue price; a price the cashier changed keeps its difference.
export const seedSales: Sale[] = rawSales.map((sale) => ({
  ...sale,
  items: sale.items.map((item) => {
    const d = discounted(item.slug, item.size, sale.createdAt, "pos");
    if (!d) return item;
    const typed = item.unitPrice - item.catalogPrice;
    return {
      ...item,
      catalogPrice: d.price,
      unitPrice: Math.max(10000, d.price + typed),
      discountId: d.discountId,
      discountName: d.discountName,
      listPrice: d.listPrice,
    };
  }),
}));

/**
 * A few log lines so the activity page isn't blank on a fresh browser. They
 * describe the seeded records above, signed by the seeded staff.
 */
export const seedActivity: ActivityEntry[] = (() => {
  const entries: ActivityEntry[] = [];
  const sign = (i: number) => seedStaff[i % seedStaff.length];
  const at = (iso: string, minutes: number) =>
    new Date(new Date(iso).getTime() + minutes * 60 * 1000).toISOString();

  seedOrders.slice(0, 8).forEach((order, i) => {
    const by = sign(i + 1);
    entries.push({
      id: `act-o${order.number}`,
      createdAt: order.createdAt,
      staffId: by.id,
      staffName: by.name,
      module: "orders",
      action: "create",
      target: `#${order.number}`,
      targetId: order.id,
    });
    if (order.status !== "pending") {
      entries.push({
        id: `act-s${order.number}`,
        createdAt: at(order.createdAt, 95),
        staffId: by.id,
        staffName: by.name,
        module: "orders",
        action: "status",
        target: `#${order.number}`,
        targetId: order.id,
        from: "pending",
        to: order.status,
      });
    }
  });

  seedSales.slice(0, 5).forEach((sale) => {
    entries.push({
      id: `act-${sale.id}`,
      createdAt: sale.createdAt,
      staffId: sale.staffId,
      staffName: sale.staffName,
      module: "sale",
      action: sale.status === "voided" ? "void" : "create",
      target: `#S-${sale.number}`,
      targetId: sale.id,
    });
  });

  seedReturns.forEach((ret, i) => {
    const by = sign(i);
    entries.push({
      id: `act-${ret.id}`,
      createdAt: ret.createdAt,
      staffId: by.id,
      staffName: by.name,
      module: "returns",
      action: "create",
      target: products.find((p) => p.slug === ret.slug)?.name ?? ret.slug,
      targetId: ret.id,
    });
  });

  return entries.sort((x, y) => y.createdAt.localeCompare(x.createdAt));
})();

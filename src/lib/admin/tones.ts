import type { OrderStatus, ReturnStatus } from "./types";

/** Visual weight of a status chip. Always paired with a label, never colour alone. */
export type Tone = "neutral" | "success" | "warning" | "danger" | "info";

export const orderStatusTone: Record<OrderStatus, Tone> = {
  pending: "warning",
  confirmed: "info",
  shipped: "info",
  delivered: "success",
  cancelled: "danger",
};

export const returnStatusTone: Record<ReturnStatus, Tone> = {
  requested: "warning",
  approved: "info",
  completed: "success",
  rejected: "neutral",
};

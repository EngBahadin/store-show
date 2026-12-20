"use client";

import { createPortal } from "react-dom";

import { formatDateTime, useAdminI18n } from "@/lib/admin/i18n";
import { resolveOrderLocation } from "@/lib/admin/locations";
import {
  formatSalePayment,
  orderPairs,
  orderSubtotal,
  orderTotal,
  type Customer,
  type Order,
} from "@/lib/admin/types";
import { colorName, colorSwatch } from "@/lib/colors";
import { useSeller } from "@/lib/store/seller-store";
import { useStoreSettings } from "@/lib/store/store-settings";

/** Print-only order slip, portalled to `document.body`. Pair with `usePrintJob`. */
export function OrderPrintPortal({
  order,
  customer,
}: {
  order: Order;
  customer?: Customer;
}) {
  const { a, dir, locale, price, size: fmtSize } = useAdminI18n();
  const { settings } = useStoreSettings();
  const { products } = useSeller();

  if (typeof document === "undefined") return null;

  const loc = resolveOrderLocation(order, customer);
  const pairs = orderPairs(order);
  const address = [loc.city, loc.address].filter(Boolean).join(" · ");

  return createPortal(
    <div data-sale-print-portal="" dir={dir}>
      <div className="mx-auto w-full max-w-[380px] bg-white px-4 py-6 text-[#0a0a0a]">
        {/* Store */}
        <div className="flex flex-col items-center border-b-2 border-[#0a0a0a] pb-4 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- native img ensures immediate render in print dialog */}
          <img
            src={settings.logo || "/brand/lodestar-wordmark-black.png"}
            alt={settings.name}
            className="h-8 w-auto max-w-[180px] object-contain"
          />
          {settings.address[locale] && (
            <p className="mt-1.5 text-[11px] text-[#52525b]">
              {settings.address[locale]}
            </p>
          )}
          {settings.phone && (
            <p className="mt-0.5 font-mono text-[11px] text-[#52525b]" dir="ltr">
              {settings.phone}
            </p>
          )}
        </div>

        {/* Order number, date and status */}
        <div className="flex items-center justify-between border-b border-dashed border-[#a1a1aa] py-3 text-xs">
          <div>
            <div className="text-[10px] text-[#52525b]">{a.orders.order}</div>
            <div className="font-mono text-base font-extrabold">
              <bdi dir="ltr">#{order.number}</bdi>
            </div>
          </div>
          <div className="text-end">
            <div className="text-[11px] font-medium">
              {formatDateTime(order.createdAt, locale)}
            </div>
            <span className="mt-0.5 inline-block rounded border border-[#0a0a0a] px-1.5 py-0.5 text-[10px] font-bold">
              {a.orders.statuses[order.status]}
            </span>
          </div>
        </div>

        {/* Customer, delivery and payment */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-b border-dashed border-[#a1a1aa] py-3 text-[11px]">
          <div>
            <span className="block text-[10px] text-[#52525b]">
              {a.orders.customer}
            </span>
            <span className="font-semibold">
              {customer?.name ?? a.customers.unknown}
            </span>
            {customer?.phone && (
              <span className="block font-mono">
                <bdi dir="ltr">{customer.phone}</bdi>
              </span>
            )}
          </div>
          <div>
            <span className="block text-[10px] text-[#52525b]">
              {a.orders.payment}
            </span>
            <span className="font-semibold">
              {order.paymentMethod
                ? formatSalePayment(
                    {
                      paymentMethod: order.paymentMethod,
                      bankProvider: order.bankProvider,
                    },
                    a.sale.payments,
                  )
                : "—"}
            </span>
          </div>
          <div className="col-span-2">
            <span className="block text-[10px] text-[#52525b]">
              {a.orders.deliveryLocation}
            </span>
            <span className="font-semibold">{address || "—"}</span>
            {loc.label && loc.label !== loc.address && (
              <span className="block text-[#52525b]">{loc.label}</span>
            )}
          </div>
        </div>

        {/* Items */}
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#0a0a0a] text-[10px] text-[#52525b]">
              <th className="py-2 text-start font-semibold">
                {a.orders.items} ({pairs}{" "}
                {pairs === 1 ? a.common.pair : a.common.pairs})
              </th>
              <th className="px-2 py-2 text-center font-semibold">
                {a.orders.qty}
              </th>
              <th className="py-2 text-end font-semibold">
                {a.orders.lineTotal}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dashed divide-[#d4d4d8]">
            {order.items.map((item, idx) => {
              const code = products.find((p) => p.slug === item.slug)?.code;
              return (
                <tr
                  key={`${item.slug}-${item.size}-${item.color?.id ?? ""}-${idx}`}
                  className="break-inside-avoid"
                >
                  <td className="py-2.5 pe-2 align-top">
                    <div className="leading-snug font-bold">{item.name}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-[#52525b]">
                      {code && (
                        <span className="font-mono" dir="ltr">
                          {code}
                        </span>
                      )}
                      <span>EU {fmtSize(item.size)}</span>
                      {item.color && (
                        <span className="inline-flex items-center gap-1">
                          <span
                            className="inline-block size-2 rounded-full border border-black/30"
                            style={{ background: colorSwatch(item.color) }}
                          />
                          {colorName(item.color, locale)}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#52525b] tabular-nums">
                      {price(item.price)}
                    </div>
                  </td>
                  <td className="px-2 py-2.5 text-center align-top font-semibold tabular-nums">
                    ×{item.qty}
                  </td>
                  <td className="py-2.5 text-end align-top font-bold whitespace-nowrap tabular-nums">
                    {price(item.price * item.qty)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Totals */}
        <div className="mt-1 break-inside-avoid space-y-1.5 border-t-2 border-[#0a0a0a] pt-3 text-xs">
          <TotalRow label={a.orders.subtotal} value={price(orderSubtotal(order))} />
          <TotalRow label={a.orders.deliveryFee} value={price(order.deliveryFee)} />
          {order.discount > 0 && (
            <TotalRow
              label={a.orders.discount}
              value={`− ${price(order.discount)}`}
            />
          )}
          <div className="mt-2 flex items-center justify-between rounded-md bg-[#0a0a0a] px-3 py-2 text-sm font-extrabold text-white">
            <span>{a.orders.total}</span>
            <span className="tabular-nums">{price(orderTotal(order))}</span>
          </div>
        </div>

        {order.note && (
          <div className="mt-3 border-t border-dashed border-[#a1a1aa] pt-2.5 text-[11px] whitespace-pre-line">
            <span className="font-semibold">{a.common.notes}: </span>
            <span className="text-[#52525b]">{order.note}</span>
          </div>
        )}

        <p className="mt-5 border-t border-dashed border-[#a1a1aa] pt-3 text-center text-[11px] font-semibold">
          {a.sale.receiptThankYou}
        </p>
      </div>
    </div>,
    document.body,
  );
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-[#52525b]">
      <span>{label}</span>
      <span className="font-semibold text-[#0a0a0a] tabular-nums">{value}</span>
    </div>
  );
}

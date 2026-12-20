import type { Metadata } from "next";

import { AdminShell } from "@/components/admin/admin-shell";

export const metadata: Metadata = {
  title: "Lodestar — Seller Panel",
  robots: { index: false, follow: false },
};

/** The admin panel's own frame: a sidebar instead of the shopper header. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}

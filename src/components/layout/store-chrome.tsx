import { BottomNav } from "@/components/layout/bottom-nav";
import { CartSheet } from "@/components/commerce/cart-sheet";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";

/**
 * The shopper-facing frame: header, footer, mobile bottom nav and cart sheet.
 * Used by the `(store)` route group's layout and by the locale 404, which sits
 * outside that group. The admin panel deliberately does not use it.
 */
export function StoreChrome({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="flex-1 w-full">{children}</main>
      <BottomNav />
      <CartSheet />
      <SiteFooter />
    </div>
  );
}

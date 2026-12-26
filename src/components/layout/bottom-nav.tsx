"use client";

import { Home, Info, Mail, ShoppingBag, Store } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useI18n } from "@/lib/i18n/provider";
import { useCart } from "@/lib/store/cart";

export function BottomNav() {
  const { href, t } = useI18n();
  const pathname = usePathname();
  const { count, hydrated } = useCart();

  const navItems = [
    {
      id: "home",
      label: t("nav.home"),
      path: "/",
      icon: Home,
      exact: true,
    },
    {
      id: "shop",
      label: t("nav.shop"),
      path: "/shop/",
      icon: Store,
      exact: false,
    },
    {
      id: "cart",
      label: t("nav.cart"),
      path: "/cart/",
      icon: ShoppingBag,
      exact: false,
    },
    {
      id: "about",
      label: t("nav.about"),
      path: "/about/",
      icon: Info,
      exact: false,
    },
    {
      id: "contact",
      label: t("nav.contact"),
      path: "/contact/",
      icon: Mail,
      exact: false,
    },
  ];

  const isCurrentActive = (itemPath: string, exact: boolean) => {
    const target = href(itemPath);
    const cleanTarget = target.split("?")[0].replace(/\/$/, "");
    const cleanPath = pathname.replace(/\/$/, "");

    if (cleanTarget === href("/").replace(/\/$/, "")) {
      return cleanPath === cleanTarget;
    }

    return exact ? cleanPath === cleanTarget : cleanPath.startsWith(cleanTarget);
  };

  return (
    <nav
      aria-label={t("nav.mobile")}
      className="fixed bottom-0 inset-x-0 z-40 bg-background border-t border-border text-foreground sm:hidden h-[62px] px-2 flex items-center justify-around safe-area-bottom transition-colors"
    >
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = isCurrentActive(item.path, item.exact);

        return (
          <Link
            key={item.id}
            href={href(item.path)}
            aria-current={active ? "page" : undefined}
            className={`flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-1 border-b-4 pt-1 transition-colors ${
              active ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <span className="relative">
              <Icon className={`w-[18px] h-[18px] ${active ? "stroke-[2.2]" : "stroke-[1.6]"}`} />
              {item.id === "cart" && hydrated && count > 0 && (
                <span className="absolute -top-1.5 -end-2 min-w-4 h-4 px-1 bg-foreground text-background text-[9px] font-bold rounded-full flex items-center justify-center">
                  {count}
                </span>
              )}
            </span>
            <span className="text-center text-[10px] font-bold uppercase tracking-wide">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

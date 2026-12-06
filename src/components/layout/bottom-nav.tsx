"use client";

import { Home, Info, Mail, ShoppingBag, Store } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useI18n } from "@/lib/i18n/provider";
import { useCart } from "@/lib/store/cart";

export function BottomNav() {
  const { href, locale } = useI18n();
  const pathname = usePathname();
  const { count, hydrated } = useCart();

  const navItems = [
    {
      id: "home",
      label: locale === "ku" ? "سەرەکی" : locale === "ar" ? "الرئيسية" : "Home",
      path: "/",
      icon: Home,
      exact: true,
    },
    {
      id: "shop",
      label: locale === "ku" ? "فرۆشگا" : locale === "ar" ? "المتجر" : "Shop",
      path: "/shop/",
      icon: Store,
      exact: false,
    },
    {
      id: "cart",
      label: locale === "ku" ? "سەبەتە" : locale === "ar" ? "السلة" : "Cart",
      path: "/cart/",
      icon: ShoppingBag,
      exact: false,
    },
    {
      id: "about",
      label: locale === "ku" ? "دەربارە" : locale === "ar" ? "من نحن" : "About",
      path: "/about/",
      icon: Info,
      exact: false,
    },
    {
      id: "contact",
      label: locale === "ku" ? "پەیوەندی" : locale === "ar" ? "اتصل بنا" : "Contact",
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
      aria-label="Mobile Navigation"
      className="fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur-lg border-t border-border text-card-foreground sm:hidden h-[62px] px-2 flex items-center justify-around safe-area-bottom transition-colors"
    >
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = isCurrentActive(item.path, item.exact);

        return (
          <Link
            key={item.id}
            href={href(item.path)}
            className={`flex-1 flex flex-col items-center justify-center gap-1 h-full transition-colors ${
              active ? "text-foreground font-bold" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <span className="relative">
              <Icon className={`w-[18px] h-[18px] ${active ? "stroke-[2.2]" : "stroke-[1.6]"}`} />
              {item.id === "cart" && hydrated && count > 0 && (
                <span className="absolute -top-1.5 -end-2 min-w-4 h-4 px-1 bg-[#E01B24] text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                  {count}
                </span>
              )}
            </span>
            <span className="text-[10px] tracking-tight">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

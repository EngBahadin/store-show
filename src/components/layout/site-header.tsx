"use client";

import { Heart, Search, ShoppingBag, User } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Logo } from "@/components/brand/logo";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { useI18n } from "@/lib/i18n/provider";
import { useAuth } from "@/lib/auth/google";
import { useCart } from "@/lib/store/cart";
import { useWishlist } from "@/lib/store/wishlist";

export function SiteHeader() {
  const { href, locale } = useI18n();
  const pathname = usePathname();
  const { count: cartCount, hydrated: cartHydrated } = useCart();
  const { user, hydrated: authHydrated } = useAuth();
  const { count: wishlistCount, hydrated: wishlistHydrated } = useWishlist();

  const navLinks = [
    {
      href: "/",
      label: locale === "ku" ? "سەرەکی" : locale === "ar" ? "الرئيسية" : "Home",
      exact: true,
    },
    {
      href: "/shop",
      label: locale === "ku" ? "فرۆشگا" : locale === "ar" ? "المتجر" : "Shop",
    },
    {
      href: "/about",
      label: locale === "ku" ? "دەربارە" : locale === "ar" ? "من نحن" : "About",
    },
    {
      href: "/contact",
      label:
        locale === "ku" ? "پەیوەندی" : locale === "ar" ? "اتصل بنا" : "Contact",
    },
  ];

  const isActive = (link: (typeof navLinks)[number]) => {
    const target = href(link.href.split("?")[0]).replace(/\/$/, "");
    const current = pathname.replace(/\/$/, "");
    return "exact" in link && link.exact ? current === target : current.startsWith(target);
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-background/95 backdrop-blur-md border-b border-border text-foreground">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Left Side: Brand Logo & Desktop Navigation */}
        <div className="flex items-center gap-6 sm:gap-8">
          <Logo href={href("/")} variant="wordmark" />

          {/* Desktop Navigation Links (hidden on mobile, visible on desktop) */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold">
            {navLinks.map((link) => {
              const active = isActive(link);
              return (
                <Link
                  key={link.href}
                  href={href(link.href)}
                  className={`transition-colors hover:text-foreground flex items-center leading-none ${
                    active
                        ? "text-foreground font-bold"
                        : "text-muted-foreground"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right Side: Search, Wishlist, Cart, Theme, Language */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Search Button: opens the shop with its search box focused */}
          <Link
            href={`${href("/shop/")}#search`}
            onClick={(e) => {
              // Already on the shop: just jump into the search box.
              const box = document.getElementById("shop-search");
              if (box) {
                e.preventDefault();
                box.focus();
                box.scrollIntoView({ block: "center", behavior: "smooth" });
              }
            }}
            aria-label={locale === "ku" ? "گەڕان" : locale === "ar" ? "بحث" : "Search"}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
          >
            <Search className="w-[18px] h-[18px]" />
          </Link>

          {/* Wishlist Button */}
          <Link
            href={href("/wishlist")}
            aria-label="Wishlist"
            className="relative w-9 h-9 rounded-full flex items-center justify-center hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
          >
            <Heart className="w-[18px] h-[18px]" />
            {wishlistHydrated && wishlistCount > 0 && (
              <span className="absolute top-1 end-1 w-4 h-4 bg-[#E01B24] text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                {wishlistCount}
              </span>
            )}
          </Link>

          {/* Cart */}
          <Link
            href={href("/cart")}
            aria-label="Cart"
            className="relative w-9 h-9 rounded-full flex items-center justify-center hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
          >
            <ShoppingBag className="w-[18px] h-[18px]" />
            {cartHydrated && cartCount > 0 && (
              <span className="absolute top-1 end-1 w-4 h-4 bg-[#E01B24] text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                {cartCount}
              </span>
            )}
          </Link>

          {/* Account (Google sign-in) */}
          <Link
            href={href(user ? "/profile" : "/login")}
            aria-label={user ? user.email : "Sign in"}
            title={user ? user.email : undefined}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors overflow-hidden"
          >
            {authHydrated && user?.picture ? (
              <Image
                src={user.picture}
                alt=""
                width={28}
                height={28}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-full"
              />
            ) : authHydrated && user ? (
              <span className="w-7 h-7 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center">
                {user.name.charAt(0).toUpperCase()}
              </span>
            ) : (
              <User className="w-[18px] h-[18px]" />
            )}
          </Link>

          <div className="h-5 w-px bg-border mx-0.5 hidden sm:block" />

          {/* Theme & Language Switchers */}
          <ThemeToggle />
          <LanguageSwitcher showIcon={false} />
        </div>
      </div>
    </header>
  );
}

"use client";

import { Heart, Search, ShoppingBag, User } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { LABEL } from "@/components/commerce/storefront-styles";
import { Logo } from "@/components/brand/logo";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { useI18n } from "@/lib/i18n/provider";
import { useAuth } from "@/lib/auth/google";
import { useCart } from "@/lib/store/cart";
import { useWishlist } from "@/lib/store/wishlist";

export function SiteHeader() {
  const { href, t } = useI18n();
  const pathname = usePathname();
  const { count: cartCount, hydrated: cartHydrated } = useCart();
  const { user, hydrated: authHydrated } = useAuth();
  const { count: wishlistCount, hydrated: wishlistHydrated } = useWishlist();

  const navLinks = [
    {
      href: "/",
      label: t("nav.home"),
      exact: true,
    },
    {
      href: "/shop",
      label: t("nav.shop"),
    },
    {
      href: "/about",
      label: t("nav.about"),
    },
    {
      href: "/contact",
      label: t("nav.contact"),
    },
  ];

  const isActive = (link: (typeof navLinks)[number]) => {
    const target = href(link.href.split("?")[0]).replace(/\/$/, "");
    const current = pathname.replace(/\/$/, "");
    return "exact" in link && link.exact ? current === target : current.startsWith(target);
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-background/95 backdrop-blur-md border-b border-border text-foreground">
      <div className="container-raven flex h-16 items-center justify-between gap-2 sm:h-20 sm:gap-5">
        {/* Start: Brand Logo & Desktop Navigation */}
        <div className="flex min-w-0 items-center gap-6 sm:gap-8 [&_img]:max-w-full">
          <Logo href={href("/")} variant="wordmark" />

          {/* Desktop Navigation Links (hidden on mobile, visible on desktop) */}
          <nav className={`${LABEL} hidden h-20 items-stretch gap-4 md:flex lg:gap-6`}>
            {navLinks.map((link) => {
              const active = isActive(link);
              return (
                <Link
                  key={link.href}
                  href={href(link.href)}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center whitespace-nowrap border-y-4 border-t-transparent leading-none hover:underline underline-offset-4 ${
                    active
                        ? "border-b-foreground text-foreground"
                        : "border-b-transparent text-muted-foreground"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* End: Search, Wishlist, Cart, Theme, Language */}
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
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
            aria-label={t("nav.search")}
            className="flex size-9 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
          >
            <Search className="w-[18px] h-[18px]" />
          </Link>

          {/* Wishlist Button */}
          <Link
            href={href("/wishlist")}
            aria-label={t("nav.wishlist")}
            className="relative flex size-9 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
          >
            <Heart className="w-[18px] h-[18px]" />
            {wishlistHydrated && wishlistCount > 0 && (
              <span className="absolute top-0 end-0 h-4 min-w-4 px-0.5 tabular-nums bg-foreground text-background text-[10px] font-bold rounded-full flex items-center justify-center">
                {wishlistCount}
              </span>
            )}
          </Link>

          {/* Cart */}
          <Link
            href={href("/cart")}
            aria-label={t("nav.cart")}
            className="relative flex size-9 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
          >
            <ShoppingBag className="w-[18px] h-[18px]" />
            {cartHydrated && cartCount > 0 && (
              <span className="absolute top-0 end-0 h-4 min-w-4 px-0.5 tabular-nums bg-foreground text-background text-[10px] font-bold rounded-full flex items-center justify-center">
                {cartCount}
              </span>
            )}
          </Link>

          {/* Account (Google sign-in) */}
          <Link
            href={href(user ? "/profile" : "/login")}
            aria-label={user ? user.email : t("account.signIn")}
            title={user ? user.email : undefined}
            className="flex size-9 items-center justify-center text-muted-foreground transition-colors hover:text-foreground overflow-hidden"
          >
            {authHydrated && user?.picture ? (
              <Image
                src={user.picture}
                alt=""
                width={28}
                height={28}
                referrerPolicy="no-referrer"
                className="size-7 object-cover grayscale"
              />
            ) : authHydrated && user ? (
              <span className="size-7 bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center">
                {user.name.charAt(0).toUpperCase()}
              </span>
            ) : (
              <User className="w-[18px] h-[18px]" />
            )}
          </Link>

          <div className="h-5 w-px bg-border ms-0.5 me-0.5 hidden sm:block" />

          {/* Theme & Language Switchers */}
          <ThemeToggle storefront />
          <LanguageSwitcher storefront showIcon={false} />
        </div>
      </div>
    </header>
  );
}

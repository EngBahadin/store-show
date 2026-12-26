"use client";

import {
  ArrowLeftRight,
  BadgePercent,
  BarChart3,
  Boxes,
  ExternalLink,
  History,
  LayoutDashboard,
  Package,
  ReceiptText,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Shapes,
  Tag,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { LoadingRows } from "@/components/admin/ui";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAdminI18n, type AdminDict } from "@/lib/admin/i18n";
import { setActingStaff, useSession } from "@/lib/admin/stores";
import type { Module } from "@/lib/admin/types";

type NavItem = {
  key: keyof AdminDict["nav"];
  path: string;
  icon: LucideIcon;
  /** Hidden unless the current role can view this module. */
  module?: Module;
};

const groups: { label: keyof AdminDict["nav"] | null; items: NavItem[] }[] = [
  {
    label: null,
    items: [{ key: "overview", path: "/admin/", icon: LayoutDashboard }],
  },
  {
    label: "catalog",
    items: [
      { key: "products", path: "/admin/products/", icon: Package, module: "products" },
      { key: "stock", path: "/admin/stock/", icon: Boxes, module: "stock" },
      { key: "brands", path: "/admin/brands/", icon: Tag, module: "brands" },
      { key: "categories", path: "/admin/categories/", icon: Shapes, module: "categories" },
      { key: "discounts", path: "/admin/discounts/", icon: BadgePercent, module: "discounts" },
    ],
  },
  {
    label: "sales",
    items: [
      { key: "sale", path: "/admin/sale/", icon: ReceiptText, module: "sale" },
      { key: "orders", path: "/admin/orders/", icon: ShoppingBag, module: "orders" },
      { key: "customers", path: "/admin/customers/", icon: Users, module: "customers" },
      { key: "returns", path: "/admin/returns/", icon: ArrowLeftRight, module: "returns" },
    ],
  },
  {
    label: "insights",
    items: [
      { key: "analytics", path: "/admin/analytics/", icon: BarChart3, module: "analytics" },
      { key: "activity", path: "/admin/activity/", icon: History, module: "activity" },
    ],
  },
  {
    label: "team",
    items: [
      { key: "staff", path: "/admin/staff/", icon: UserCog, module: "staff" },
      { key: "permissions", path: "/admin/permissions/", icon: ShieldCheck, module: "permissions" },
    ],
  },
  {
    label: "store",
    items: [{ key: "settings", path: "/admin/settings/", icon: Settings }],
  },
];

const trim = (p: string) => p.replace(/\/+$/, "");

function isNavActive(pathname: string, target: string, exactOnly: boolean) {
  const cleanTarget = trim(target);
  if (exactOnly) return pathname === cleanTarget;
  return pathname === cleanTarget || pathname.startsWith(`${cleanTarget}/`);
}

export function AdminShell({ children }: { children: ReactNode }) {
  const { dir } = useAdminI18n();

  return (
    <TooltipProvider>
      <SidebarProvider>
        <AdminSidebar side={dir === "rtl" ? "right" : "left"} dir={dir} />
        <SidebarInset className="min-w-0" data-admin-shell="">
          <AdminTopBar />
          <ViewingAsBar />
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pt-4 pb-6 lg:pt-5 lg:pb-8 space-y-5">
            {/* Pages read their table state from the URL (useSearchParams). */}
            <Suspense fallback={<LoadingRows />}>{children}</Suspense>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}

/**
 * While the panel is shown as another staff member ("View as" on the Staff
 * page), says so on every page, with one tap back to the owner, so nobody is
 * left stuck in a role that can't reach the Staff page.
 */
function ViewingAsBar() {
  const { a } = useAdminI18n();
  const { me, role, staff, roles } = useSession();
  if (!me || !role || role.locked) return null;
  const ownerRole = roles.find((r) => r.locked);
  const owner = staff.find((s) => s.active && s.roleId === ownerRole?.id);
  if (!owner) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
      <span>
        {a.common.viewingAs} <span className="font-semibold">{me.name}</span> · {role.name}
      </span>
      <button
        type="button"
        onClick={() => setActingStaff(owner.id)}
        className="inline-flex h-8 items-center rounded-md border border-current/30 px-3 font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
      >
        {a.common.backToOwner}
      </button>
    </div>
  );
}

/** Finds the nav entry for the current URL, for the header title. */
function useActiveItem() {
  const { href } = useAdminI18n();
  const pathname = trim(usePathname());
  return groups
    .flatMap((g) => g.items)
    .find((item) => isNavActive(pathname, href(item.path), item.path === "/admin/"));
}

function AdminTopBar() {
  const { a, href } = useAdminI18n();
  const pathname = trim(usePathname());
  const active = useActiveItem();

  // Pages that sit below a list page get a second crumb.
  const subPages: Record<string, string> = {
    "/admin/products/new/": a.products.add,
    "/admin/products/edit/": a.products.edit,
    "/admin/products/view/": a.products.view,
    "/admin/orders/new/": a.orders.add,
    "/admin/orders/edit/": a.orders.edit,
    "/admin/orders/view/": a.orders.details,
    "/admin/customers/view/": a.customers.view,
    "/admin/returns/new/": a.returns.add,
    "/admin/returns/edit/": a.returns.edit,
    "/admin/sale/cart/": a.sale.cartTitle,
    "/admin/sale/edit/": a.sale.editSale,
    "/admin/discounts/new/": a.discounts.add,
    "/admin/discounts/edit/": a.discounts.edit,
    "/admin/discounts/view/": a.discounts.view,
  };
  const subTitle =
    Object.entries(subPages).find(([path]) => pathname === trim(href(path)))?.[1] ?? null;

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur supports-backdrop-filter:bg-background/80">
      <SidebarTrigger className="-ms-1" aria-label={a.common.menu} />
      <Separator orientation="vertical" className="me-1 data-vertical:h-4 data-vertical:self-center" />
      <span className="text-xs text-muted-foreground">{a.panel}</span>
      {active && (
        <>
          <span className="text-xs text-muted-foreground" aria-hidden>
            /
          </span>
          {subTitle ? (
            <Link
              href={href(active.path)}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors truncate"
            >
              {a.nav[active.key]}
            </Link>
          ) : (
            <span className="text-sm font-semibold text-foreground truncate">
              {a.nav[active.key]}
            </span>
          )}
        </>
      )}
      {subTitle && (
        <>
          <span className="text-xs text-muted-foreground" aria-hidden>
            /
          </span>
          <span className="text-sm font-semibold text-foreground truncate">{subTitle}</span>
        </>
      )}
      <div className="ms-auto flex items-center gap-2">
        {/* Back to the shop, in a new tab, to see changes the way shoppers do. */}
        <a
          href={href("/")}
          target="_blank"
          rel="noopener"
          className="hidden sm:inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
        >
          <ExternalLink className="size-3.5" aria-hidden />
          {a.common.viewStorefront}
        </a>
        <a
          href={href("/")}
          target="_blank"
          rel="noopener"
          aria-label={a.common.viewStorefront}
          title={a.common.viewStorefront}
          className="sm:hidden inline-flex size-8 items-center justify-center rounded-lg border text-foreground hover:bg-muted transition-colors"
        >
          <ExternalLink className="size-4" aria-hidden />
        </a>
        <LanguageSwitcher className="h-8" />
        <ThemeToggle />
      </div>
    </header>
  );
}

function AdminSidebar({ side, dir }: { side: "left" | "right"; dir: "ltr" | "rtl" }) {
  const { a, href } = useAdminI18n();
  const pathname = trim(usePathname());
  const { me, role, can } = useSession();
  const { isMobile, setOpenMobile } = useSidebar();

  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar side={side} dir={dir} collapsible="offcanvas">
      {/* Same height as the top bar, so the two borders line up. */}
      <SidebarHeader className="h-14 flex-row items-center border-b px-4">
        <span className="text-sm font-bold text-foreground">{a.panel}</span>
      </SidebarHeader>

      <SidebarContent>
        <nav aria-label={a.panel}>
          {groups.map((group, gi) => {
            const items = group.items.filter((item) => !item.module || can(item.module));
            if (items.length === 0) return null;
            return (
              <SidebarGroup key={gi}>
                {group.label && <SidebarGroupLabel>{a.nav[group.label]}</SidebarGroupLabel>}
                <SidebarGroupContent>
                  <SidebarMenu>
                    {items.map((item) => {
                      const target = href(item.path);
                      const active = isNavActive(pathname, target, item.path === "/admin/");
                      const Icon = item.icon;
                      return (
                        <SidebarMenuItem key={item.key}>
                          <SidebarMenuButton
                            isActive={active}
                            tooltip={a.nav[item.key]}
                            render={
                              <Link
                                href={target}
                                onClick={closeOnMobile}
                                aria-current={active ? "page" : undefined}
                              />
                            }
                          >
                            <Icon />
                            <span>{a.nav[item.key]}</span>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            );
          })}
        </nav>
      </SidebarContent>

      <SidebarFooter className="gap-3 border-t p-3">
        {/* Who is signed in — the owner by default. */}
        <div className="flex items-center gap-2 px-1">
          <Avatar size="sm">
            <AvatarFallback className="bg-primary text-primary-foreground text-[11px] font-bold">
              {me?.name.slice(0, 1) ?? "?"}
            </AvatarFallback>
          </Avatar>
          <div className="grid min-w-0 flex-1 text-start leading-tight">
            <span className="truncate text-xs font-semibold">{me?.name}</span>
            {role && <span className="truncate text-[11px] text-muted-foreground">{role.name}</span>}
          </div>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

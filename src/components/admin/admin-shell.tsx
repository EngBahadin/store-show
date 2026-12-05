"use client";

import {
  ArrowLeftRight,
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
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { LoadingRows } from "@/components/admin/ui";
import { Logo } from "@/components/brand/logo";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
    ],
  },
  {
    label: "sales",
    items: [
      { key: "sale", path: "/admin/sale/", icon: ReceiptText, module: "sale" },
      { key: "orders", path: "/admin/orders/", icon: ShoppingBag, module: "orders" },
      { key: "returns", path: "/admin/returns/", icon: ArrowLeftRight, module: "returns" },
      { key: "customers", path: "/admin/customers/", icon: Users, module: "customers" },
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
        <SidebarInset className="min-w-0">
          <AdminTopBar />
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
            {/* Pages read their table state from the URL (useSearchParams). */}
            <Suspense fallback={<LoadingRows />}>{children}</Suspense>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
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
    "/admin/returns/new/": a.returns.add,
    "/admin/returns/edit/": a.returns.edit,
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
      <div className="ms-auto flex items-center gap-1">
        <ThemeToggle />
      </div>
    </header>
  );
}

function AdminSidebar({ side, dir }: { side: "left" | "right"; dir: "ltr" | "rtl" }) {
  const { a, href } = useAdminI18n();
  const pathname = trim(usePathname());
  const { me, role, can, staff } = useSession();
  const { isMobile, setOpenMobile } = useSidebar();

  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  const activeStaff = staff.filter((s) => s.active);

  return (
    <Sidebar side={side} dir={dir} collapsible="offcanvas">
      <SidebarHeader className="h-14 flex-row items-center gap-2.5 border-b px-4">
        <Logo variant="wordmark" href={href("/admin/")} className="[&_img]:h-6!" />
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          {a.panel}
        </span>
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
        {/* "View as" switch — previews the panel through another role. */}
        <div className="space-y-1.5">
          <span className="px-1 text-[11px] text-muted-foreground">{a.common.viewAs}</span>
          <Select
            items={activeStaff.map((s) => ({ value: s.id, label: s.name }))}
            value={me?.id ?? null}
            onValueChange={(id) => id && setActingStaff(id)}
          >
            <SelectTrigger
              className="h-auto w-full bg-background py-1.5 ps-1.5"
              aria-label={a.common.viewAs}
              title={a.common.viewAsHint}
            >
              <Avatar size="sm">
                <AvatarFallback className="bg-primary text-primary-foreground text-[11px] font-bold">
                  {me?.name.slice(0, 1) ?? "?"}
                </AvatarFallback>
              </Avatar>
              <div className="grid min-w-0 flex-1 text-start leading-tight">
                <SelectValue className="truncate text-xs font-semibold" />
                {role && <span className="truncate text-[11px] text-muted-foreground">{role.name}</span>}
              </div>
            </SelectTrigger>
            <SelectContent>
              {activeStaff.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center justify-between gap-2">
          <LanguageSwitcher className="h-8" />
        </div>

        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              variant="outline"
              render={<Link href={href("/")} onClick={closeOnMobile} />}
            >
              <ExternalLink className="rtl:-scale-x-100" />
              <span>{a.common.viewStorefront}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

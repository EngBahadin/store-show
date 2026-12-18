"use client";

import { Lock, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  ConfirmDialog,
  FormDialog,
  LoadingRows,
  NoAccess,
  PageHeader,
  RowActions,
  StatusBadge,
  TextInput,
} from "@/components/admin/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useDirty } from "@/lib/admin/use-dirty";
import { logActivity, useRoles, useSession, useStaff } from "@/lib/admin/stores";
import {
  actions,
  moduleActions as actionsFor,
  modules,
  newId,
  type Action,
  type Module,
  type Role,
} from "@/lib/admin/types";

export default function PermissionsPage() {
  const { a, locale } = useAdminI18n();
  const { can } = useSession();
  const roles = useRoles();
  const { items: staff } = useStaff();

  const [editing, setEditing] = useState<Role | "new" | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  if (!can("permissions")) return <NoAccess />;
  if (!roles.hydrated) return <LoadingRows />;

  const members = (roleId: string) => staff.filter((s) => s.roleId === roleId);

  const requestDelete = (role: Role) => {
    if (role.locked) return;
    if (members(role.id).length > 0) return toast.error(a.permissions.roleInUse);
    setConfirm(role.id);
  };

  return (
    <>
      <PageHeader
        title={a.nav.permissions}
        subtitle={a.permissions.subtitle}
        actions={
          can("permissions", "create") && (
            <Button onClick={() => setEditing("new")}>
              <Plus data-icon="inline-start" />
              {a.permissions.add}
            </Button>
          )
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {roles.items.map((role) => {
          const people = members(role.id);
          return (
            <Card key={role.id} className="border">
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5 font-semibold">
                  {role.locked && <Lock className="size-3.5 text-muted-foreground" />}
                  {role.name}
                </CardTitle>
                <CardDescription className="text-xs">{role.description}</CardDescription>
                <CardAction>
                  <RowActions
                    onEdit={can("permissions", "edit") ? () => setEditing(role) : undefined}
                    onDelete={can("permissions", "delete") && !role.locked ? () => requestDelete(role) : undefined}
                  />
                </CardAction>
              </CardHeader>

              <CardContent className="flex flex-1 flex-wrap content-start gap-1.5">
                {role.locked ? (
                  <StatusBadge tone="info">{a.permissions.locked}</StatusBadge>
                ) : (
                  modules
                    .filter((m) => role.permissions[m]?.includes("view"))
                    .map((m) => {
                      const full = (role.permissions[m]?.length ?? 0) === actionsFor(m).length;
                      return (
                        <Badge key={m} variant={full ? "secondary" : "outline"} className={full ? "" : "text-muted-foreground"}>
                          {a.nav[m]}
                          {!full &&
                            `: ${(role.permissions[m] ?? []).map((act) => a.permissions.actions[act]).join(locale === "en" ? ", " : "، ")}`}
                        </Badge>
                      );
                    })
                )}
              </CardContent>

              <CardFooter className="justify-between gap-3 text-xs">
                <span className="text-muted-foreground">{a.permissions.members}</span>
                <span className="font-semibold truncate">
                  {people.length === 0 ? "—" : people.map((p) => p.name).join(locale === "en" ? ", " : "، ")}
                </span>
              </CardFooter>
            </Card>
          );
        })}
      </div>

      {editing && (
        <RoleForm
          role={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onDelete={
            editing !== "new" && !editing.locked && can("permissions", "delete")
              ? () => {
                  setEditing(null);
                  requestDelete(editing);
                }
              : undefined
          }
        />
      )}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        onConfirm={() => {
          if (!confirm) return;
          const gone = roles.items.find((r) => r.id === confirm);
          roles.remove(confirm);
          if (gone) logActivity({ module: "permissions", action: "delete", target: gone.name, targetId: gone.id });
          toast.success(a.common.deleted);
        }}
      />
    </>
  );
}

function RoleForm({
  role,
  onClose,
  onDelete,
}: {
  role: Role | null;
  onClose: () => void;
  onDelete?: () => void;
}) {
  const { a } = useAdminI18n();
  const roles = useRoles();

  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [perms, setPerms] = useState<Role["permissions"]>(
    role?.permissions ?? { products: ["view"], orders: ["view"] },
  );
  const locked = Boolean(role?.locked);
  // Editing: Save stays off until something is changed.
  const { dirty } = useDirty({ name, description, perms });

  const has = (m: Module, act: Action) => locked || Boolean(perms[m]?.includes(act));

  const toggle = (m: Module, act: Action) =>
    setPerms((prev) => {
      const current = new Set(prev[m] ?? []);
      if (current.has(act)) {
        current.delete(act);
        // No view means nothing else makes sense.
        if (act === "view") current.clear();
      } else {
        current.add(act);
        current.add("view");
      }
      return { ...prev, [m]: actions.filter((x) => current.has(x)) };
    });

  const setRow = (m: Module, all: boolean) =>
    setPerms((prev) => ({ ...prev, [m]: all ? [...actionsFor(m)] : [] }));

  const submit = () => {
    if (!name.trim()) {
      toast.error(a.common.required);
      return;
    }
    const data = {
      name: name.trim(),
      description: description.trim(),
      permissions: locked ? role!.permissions : perms,
    };
    if (role) {
      roles.update(role.id, data);
      logActivity({ module: "permissions", action: "update", target: data.name, targetId: role.id });
      toast.success(a.common.saved);
    } else {
      const id = newId("role");
      roles.create({ id, ...data });
      logActivity({ module: "permissions", action: "create", target: data.name, targetId: id });
      toast.success(a.common.created);
    }
    onClose();
  };

  return (
    <FormDialog
      open
      wide
      onOpenChange={(open) => !open && onClose()}
      title={role ? a.permissions.edit : a.permissions.add}
      onSubmit={submit}
      onDelete={onDelete}
      submitDisabled={Boolean(role) && !dirty}
    >
      <div className="grid sm:grid-cols-2 gap-3">
        <TextInput label={a.permissions.roleName} value={name} onChange={setName} required />
        <TextInput label={a.permissions.description} value={description} onChange={setDescription} />
      </div>

      {locked && (
        <Alert>
          <Lock />
          <AlertDescription className="text-xs">{a.permissions.lockedHint}</AlertDescription>
        </Alert>
      )}

      <div className="rounded-lg border overflow-hidden">
        <Table className="text-xs" containerClassName="rounded-none! border-0!">
          <TableHeader className="bg-card">
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col" className="px-3 text-xs font-semibold text-muted-foreground">
                {a.permissions.module}
              </TableHead>
              {actions.map((act) => (
                <TableHead key={act} scope="col" className="px-2 text-center text-xs font-semibold text-muted-foreground">
                  {a.permissions.actions[act]}
                </TableHead>
              ))}
              <TableHead scope="col" className="px-3">
                <span className="sr-only">{a.common.actions}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {modules.map((m) => {
              const full = actionsFor(m).every((act) => has(m, act));
              return (
                <TableRow key={m}>
                  <TableHead scope="row" className="px-3 font-semibold">
                    {a.nav[m]}
                  </TableHead>
                  {actions.map((act) => (
                    <TableCell key={act} className="px-2">
                      <div className="flex justify-center">
                        {actionsFor(m).includes(act) ? (
                          <Checkbox
                            checked={has(m, act)}
                            disabled={locked}
                            onCheckedChange={() => toggle(m, act)}
                            aria-label={`${a.nav[m]} · ${a.permissions.actions[act]}`}
                            className="disabled:opacity-60"
                          />
                        ) : (
                          <span className="text-muted-foreground/40">—</span>
                        )}
                      </div>
                    </TableCell>
                  ))}
                  <TableCell className="px-3 text-end">
                    {!locked && (
                      <Button variant="link" size="xs" onClick={() => setRow(m, !full)} className="text-muted-foreground">
                        {full ? a.permissions.clearAll : a.permissions.grantAll}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </FormDialog>
  );
}

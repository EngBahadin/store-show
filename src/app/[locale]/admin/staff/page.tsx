"use client";

import { Eye, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  ConfirmDialog,
  FilterChips,
  FormDialog,
  IconAction,
  LoadingRows,
  NoAccess,
  PageHeader,
  Panel,
  RowActions,
  SearchInput,
  SelectInput,
  StatusBadge,
  Switch,
  TextInput,
  Toolbar,
} from "@/components/admin/ui";
import { DataTable, type Column } from "@/components/admin/data-table";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import { logActivity, setActingStaff, useRoles, useSession, useStaff } from "@/lib/admin/stores";
import { createLocalSource } from "@/lib/admin/table-query";
import { useServerTable } from "@/lib/admin/use-server-table";
import { newId, type Role, type Staff } from "@/lib/admin/types";
import { site } from "@/lib/site";

/** True when the change would leave no active member on a locked (owner) role. */
function leavesNoOwner(staff: Staff[], roles: Role[], next: Staff[]) {
  const ownerIds = new Set(roles.filter((r) => r.locked).map((r) => r.id));
  const hadOwner = staff.some((s) => s.active && ownerIds.has(s.roleId));
  return hadOwner && !next.some((s) => s.active && ownerIds.has(s.roleId));
}

export default function StaffPage() {
  const { a, locale } = useAdminI18n();
  const { can, me } = useSession();
  const staff = useStaff();
  const { items: roles } = useRoles();

  const [editing, setEditing] = useState<Staff | "new" | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const roleById = useMemo(() => new Map(roles.map((r) => [r.id, r])), [roles]);

  const source = useMemo(
    () =>
      createLocalSource(staff.items, {
        searchText: (s) => `${s.name} ${s.email} ${s.phone}`,
        filters: { state: (s, value) => (value === "active" ? s.active : !s.active) },
        sorters: {
          name: (s) => s.name,
          role: (s) => roleById.get(s.roleId)?.name,
          branch: (s) => s.branch,
          phone: (s) => s.phone,
          joined: (s) => s.joinedAt,
          status: (s) => (s.active ? 0 : 1),
        },
      }),
    [staff.items, roleById],
  );
  const table = useServerTable({ source, filterKeys: ["state"], defaults: { sort: { id: "name", desc: false } } });
  const filter = (table.query.filters.state ?? "all") as "all" | "active" | "inactive";

  if (!can("staff")) return <NoAccess />;
  if (!staff.hydrated) return <LoadingRows />;

  const canEdit = can("staff", "edit");
  const canDelete = can("staff", "delete");

  const requestDelete = (member: Staff) => {
    if (member.id === me?.id) return toast.error(a.staff.cantDeleteSelf);
    if (leavesNoOwner(staff.items, roles, staff.items.filter((s) => s.id !== member.id)))
      return toast.error(a.staff.ownerRequired);
    setConfirm(member.id);
  };

  const columns: Column<Staff>[] = [
    {
      key: "name",
      header: a.common.name,
      sortable: true,
      cell: (s) => (
        <div className="flex items-center gap-3 min-w-[150px]">
          <Avatar>
            <AvatarFallback className="bg-primary text-primary-foreground text-xs font-bold">
              {s.name.slice(0, 1)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="font-bold truncate flex items-center gap-1.5">
              {s.name}
              {s.id === me?.id && <StatusBadge tone="info">{a.staff.you}</StatusBadge>}
            </div>
            <div className="text-[10px] text-muted-foreground" dir="ltr">
              {s.email || s.phone}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "role",
      header: a.staff.role,
      label: a.staff.role,
      sortable: true,
      cell: (s) => <span className="font-semibold">{roleById.get(s.roleId)?.name ?? "—"}</span>,
    },
    { key: "branch", label: a.staff.branch, sortable: true, header: a.staff.branch, hideBelow: "md", cell: (s) => s.branch || "—" },
    {
      key: "phone",
      header: a.common.phone,
      label: a.common.phone,
      sortable: true,
      hideBelow: "lg",
      cell: (s) => <span dir="ltr">{s.phone || "—"}</span>,
    },
    {
      key: "joined",
      header: a.staff.joined,
      label: a.staff.joined,
      sortable: true,
      hideBelow: "lg",
      cell: (s) => <span className="text-muted-foreground whitespace-nowrap">{formatDate(s.joinedAt, locale)}</span>,
    },
    {
      key: "status",
      header: a.common.status,
      label: a.common.status,
      sortable: true,
      cell: (s) => (
        <StatusBadge tone={s.active ? "success" : "neutral"}>
          {s.active ? a.common.active : a.common.inactive}
        </StatusBadge>
      ),
    },
    {
      key: "actions",
      header: <span className="sr-only">{a.common.actions}</span>,
      cell: (s) => (
        <RowActions
          onEdit={canEdit ? () => setEditing(s) : undefined}
          onDelete={canDelete ? () => requestDelete(s) : undefined}
        >
          {s.active && s.id !== me?.id && (
            <IconAction
              label={`${a.staff.switchTo} ${s.name}`}
              onClick={() => {
                setActingStaff(s.id);
                toast.success(`${a.staff.switchTo} ${s.name}`);
              }}
            >
              <Eye />
            </IconAction>
          )}
        </RowActions>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={a.nav.staff}
        subtitle={a.staff.subtitle}
        actions={
          can("staff", "create") && (
            <Button onClick={() => setEditing("new")}>
              <Plus data-icon="inline-start" />
              {a.staff.add}
            </Button>
          )
        }
      />

      <Toolbar>
        <FilterChips
          value={filter}
          onChange={(value) => table.setFilter("state", value)}
          options={[
            { id: "all", label: a.common.all, count: staff.items.length },
            { id: "active", label: a.common.active, count: staff.items.filter((s) => s.active).length },
            { id: "inactive", label: a.common.inactive, count: staff.items.filter((s) => !s.active).length },
          ]}
        />
        <SearchInput value={table.query.search} onChange={table.setSearch} />
      </Toolbar>

      <Panel>
        <DataTable table={table} columns={columns} rowKey={(s) => s.id} onRowClick={canEdit ? setEditing : undefined} />
      </Panel>

      {editing && (
        <StaffForm
          member={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onDelete={
            editing !== "new" && canDelete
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
          const gone = staff.items.find((s) => s.id === confirm);
          staff.remove(confirm);
          if (gone) logActivity({ module: "staff", action: "delete", target: gone.name, targetId: gone.id });
          toast.success(a.common.deleted);
        }}
      />
    </>
  );
}

function StaffForm({
  member,
  onClose,
  onDelete,
}: {
  member: Staff | null;
  onClose: () => void;
  onDelete?: () => void;
}) {
  const { a, locale } = useAdminI18n();
  const staff = useStaff();
  const { items: roles } = useRoles();
  const { me } = useSession();

  const [name, setName] = useState(member?.name ?? "");
  const [phone, setPhone] = useState(member?.phone ?? "");
  const [email, setEmail] = useState(member?.email ?? "");
  const [roleId, setRoleId] = useState(member?.roleId ?? roles.find((r) => !r.locked)?.id ?? roles[0]?.id ?? "");
  const [branch, setBranch] = useState(member?.branch ?? "");
  const [active, setActive] = useState(member?.active ?? true);

  const submit = () => {
    if (!name.trim() || !roleId) {
      toast.error(a.common.required);
      return;
    }
    const data = { name: name.trim(), phone: phone.trim(), email: email.trim(), roleId, branch: branch.trim(), active };

    if (member) {
      if (member.id === me?.id && !active) return toast.error(a.staff.cantDeleteSelf);
      const next = staff.items.map((s) => (s.id === member.id ? { ...s, ...data } : s));
      if (leavesNoOwner(staff.items, roles, next)) return toast.error(a.staff.ownerRequired);
      staff.update(member.id, data);
      logActivity({ module: "staff", action: "update", target: data.name, targetId: member.id });
      toast.success(a.common.saved);
    } else {
      const id = newId("stf");
      staff.create({ id, joinedAt: new Date().toISOString(), ...data });
      logActivity({ module: "staff", action: "create", target: data.name, targetId: id });
      toast.success(a.common.created);
    }
    onClose();
  };

  const branches = site.branches.map((b) => b.name[locale]);

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={member ? a.staff.edit : a.staff.add}
      onSubmit={submit}
      onDelete={onDelete}
    >
      <TextInput label={a.common.name} value={name} onChange={setName} required />
      <div className="grid grid-cols-2 gap-3">
        <TextInput label={a.common.phone} value={phone} onChange={setPhone} type="tel" dir="ltr" />
        <TextInput label={a.common.email} value={email} onChange={setEmail} type="email" dir="ltr" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <SelectInput
          label={a.staff.role}
          required
          value={roleId}
          onChange={setRoleId}
          options={roles.map((r) => ({ value: r.id, label: r.name }))}
        />
        <SelectInput
          label={a.staff.branch}
          value={branch}
          onChange={setBranch}
          placeholder="—"
          options={[...new Set([...branches, ...(branch ? [branch] : [])])].map((b) => ({ value: b, label: b }))}
        />
      </div>
      <Switch label={active ? a.common.active : a.common.inactive} checked={active} onChange={setActive} />
    </FormDialog>
  );
}

"use client";

import { useState } from "react";
import { toast } from "sonner";

import { FormDialog, Switch, TextArea, TextInput } from "@/components/admin/ui";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useDirty } from "@/lib/admin/use-dirty";
import { logActivity, useCustomers } from "@/lib/admin/stores";
import { newId, type Customer } from "@/lib/admin/types";

/** Create or edit a customer. Their purchase history lives on the details page. */
export function CustomerForm({
  customer,
  onClose,
  onDelete,
}: {
  customer: Customer | null;
  onClose: () => void;
  onDelete?: () => void;
}) {
  const { a } = useAdminI18n();
  const customers = useCustomers();

  const [name, setName] = useState(customer?.name ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [city, setCity] = useState(customer?.city ?? "Sulaymaniyah");
  const [address, setAddress] = useState(customer?.address ?? "");
  const [vip, setVip] = useState(customer?.vip ?? false);
  const [note, setNote] = useState(customer?.note ?? "");

  // Editing: Save stays off until something is changed.
  const { dirty } = useDirty({ name, phone, city, address, vip, note });

  const submit = () => {
    if (!name.trim() || !phone.trim()) {
      toast.error(a.common.required);
      return;
    }
    const data = {
      name: name.trim(),
      phone: phone.trim(),
      city: city.trim(),
      address: address.trim(),
      vip,
      note: note.trim(),
    };
    if (customer) {
      customers.update(customer.id, data);
      logActivity({ module: "customers", action: "update", target: data.name, targetId: customer.id });
      toast.success(a.common.saved);
    } else {
      const id = newId("cus");
      customers.create({ id, createdAt: new Date().toISOString(), ...data });
      logActivity({ module: "customers", action: "create", target: data.name, targetId: id });
      toast.success(a.common.created);
    }
    onClose();
  };

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={customer ? a.customers.edit : a.customers.add}
      onSubmit={submit}
      onDelete={onDelete}
      submitDisabled={Boolean(customer) && !dirty}
    >
      <TextInput label={a.common.name} value={name} onChange={setName} required />
      <div className="grid grid-cols-2 gap-3">
        <TextInput
          label={a.common.phone}
          value={phone}
          onChange={setPhone}
          type="tel"
          dir="ltr"
          required
          placeholder="0750 000 0000"
        />
        <TextInput label={a.common.city} value={city} onChange={setCity} />
      </div>
      <TextInput label={a.common.address} value={address} onChange={setAddress} />
      <Switch label={a.customers.vip} checked={vip} onChange={setVip} />
      <TextArea label={`${a.common.notes} (${a.common.optional})`} value={note} onChange={setNote} />
    </FormDialog>
  );
}

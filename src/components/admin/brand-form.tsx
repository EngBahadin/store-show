"use client";

import { ImagePlus, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Field, FormDialog, TextInput } from "@/components/admin/ui";
import { BrandMark, brandMarkKind } from "@/components/brand/brand-mark";
import type { BrandItem } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useDirty } from "@/lib/admin/use-dirty";
import { compressImageFile } from "@/lib/admin/image";
import { logActivity } from "@/lib/admin/stores";
import { useBrands } from "@/lib/store/brands";

const sameName = (x: string, y: string) => x.trim().toLowerCase() === y.trim().toLowerCase();

/** Adds a brand, or edits one: its name and optional logo. */
export function BrandForm({
  brand,
  onClose,
  onDelete,
  onCreated,
}: {
  brand: BrandItem | null;
  onClose: () => void;
  onDelete?: () => void;
  /** Called with a brand made here (not on edit). */
  onCreated?: (brand: BrandItem) => void;
}) {
  const { a } = useAdminI18n();
  const { brands, addBrand, updateBrand } = useBrands();
  const [name, setName] = useState(brand?.name ?? "");
  const [image, setImage] = useState(brand?.image ?? "");
  const [uploading, setUploading] = useState(false);
  // Editing: Save stays off until something is changed.
  const { dirty } = useDirty({ name, image });
  const fileRef = useRef<HTMLInputElement>(null);

  const pickFile = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error(a.brands.logoError);
    setUploading(true);
    try {
      // Logos only ever render a few dozen pixels tall, so keep them small.
      setImage(await compressImageFile(file, 320));
    } catch {
      toast.error(a.brands.logoError);
    } finally {
      setUploading(false);
    }
  };

  // What the logo will look like: the upload, else the built-in mark, else initials.
  const kind = brandMarkKind(brand?.id ?? "", image);

  const submit = () => {
    const clean = name.trim();
    if (!clean) return toast.error(a.common.required);
    if (brands.some((b) => b.id !== brand?.id && sameName(b.name, clean))) return toast.error(a.brands.exists);

    if (brand) {
      updateBrand(brand.id, { name: clean, image });
      logActivity({
        module: "brands",
        action: "update",
        target: clean,
        targetId: brand.id,
        ...(brand.name !== clean && { from: brand.name, to: clean }),
      });
      toast.success(a.common.saved);
    } else {
      const created = addBrand(clean, image);
      logActivity({ module: "brands", action: "create", target: created.name, targetId: created.id });
      toast.success(a.common.created);
      onCreated?.(created);
    }
    onClose();
  };

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={brand ? a.brands.edit : a.brands.add}
      onSubmit={submit}
      onDelete={onDelete}
      submitDisabled={Boolean(brand) && !dirty}
    >
      <TextInput label={a.common.name} value={name} onChange={setName} required placeholder="New Balance" />

      <Field label={a.brands.logo} hint={a.brands.logoHint}>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void pickFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {/* The box is the upload: click it or drop an image on it. */}
        <div className="relative w-fit">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void pickFile(e.dataTransfer.files?.[0]);
            }}
            disabled={uploading}
            aria-label={a.brands.uploadLogo}
            title={a.brands.uploadLogo}
            className="flex h-28 w-40 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed bg-card text-foreground transition-colors hover:border-foreground/40 hover:bg-muted/40 disabled:cursor-wait disabled:opacity-60"
          >
            {kind ? (
              <BrandMark
                brand={brand?.id ?? ""}
                image={image}
                className={kind === "path" ? "size-12" : "h-14 max-w-[85%]"}
              />
            ) : (
              <>
                <ImagePlus className="size-7 text-muted-foreground" />
                <span className="text-[11px] text-muted-foreground">{a.brands.uploadLogo}</span>
              </>
            )}
          </button>
          {image && (
            <button
              type="button"
              onClick={() => setImage("")}
              aria-label={a.brands.removeLogo}
              title={a.brands.removeLogo}
              className="absolute -inset-e-2 -top-2 flex size-6 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm transition-colors hover:bg-primary hover:text-primary-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </Field>
    </FormDialog>
  );
}

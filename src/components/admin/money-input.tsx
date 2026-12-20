"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { Field } from "@/components/admin/ui";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { useI18n } from "@/lib/i18n/provider";
import { currencyTools, moneyDigits, type CurrencySettings } from "@/lib/store/money";
import { cn } from "@/lib/utils";

type AmountProps = {
  value: number;
  onChange: (value: number) => void;
  settings?: CurrencySettings;
  emptyZero?: boolean;
};

export function MoneyControl({
  value, onChange, settings, emptyZero, className, onBlur, ...props
}: AmountProps & Omit<ComponentProps<typeof InputGroupInput>, "value" | "onChange">) {
  const context = useI18n();
  const money = settings ? currencyTools(settings, context.locale) : context;
  const decimals = money.currencyCode === "USD";
  const [draft, setDraft] = useState<string | null>(null);
  const amount = money.toCurrency(value);
  const displayed = emptyZero && !amount ? "" : String(amount);

  return (
    <InputGroupInput
      {...props}
      type="text"
      dir="ltr"
      inputMode={decimals ? "decimal" : "numeric"}
      value={draft ?? displayed}
      onChange={(event) => {
        const text = moneyDigits(event.target.value, decimals);
        const next = Number(text);
        if (Number.isFinite(next) && Number.isSafeInteger(money.fromCurrency(next))) {
          setDraft(text);
          onChange(money.fromCurrency(next));
        } else if (text === ".") {
          setDraft(text);
          onChange(0);
        }
      }}
      onBlur={(event) => {
        setDraft(null);
        onBlur?.(event);
      }}
      className={cn("text-start tabular-nums", className)}
    />
  );
}

export function MoneyInput({
  label, hint, required, ...props
}: AmountProps & { label: string; hint?: ReactNode; required?: boolean; disabled?: boolean }) {
  const id = useId();
  const context = useI18n();
  const currency = props.settings ? currencyTools(props.settings, context.locale).currency : context.currency;
  return (
    <Field label={label} htmlFor={id} hint={hint} required={required}>
      <InputGroup className="h-9">
        <MoneyControl id={id} {...props} />
        <InputGroupAddon align="inline-end"><InputGroupText>{currency}</InputGroupText></InputGroupAddon>
      </InputGroup>
    </Field>
  );
}

"use client";

import type { Ref } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { SaleUnit } from "@/lib/types";

interface QtyInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onCommit?: (value: string) => void;
  unit: SaleUnit;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
  invalid?: boolean;
  disabled?: boolean;
  inputRef?: Ref<HTMLInputElement>;
}

export function QtyInput({
  id,
  value,
  onChange,
  onCommit,
  unit,
  ariaLabel,
  placeholder,
  className,
  invalid = false,
  disabled = false,
  inputRef,
}: QtyInputProps) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <Input
        ref={inputRef}
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => onCommit?.(value)}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            !event.nativeEvent.isComposing &&
            event.keyCode !== 229
          ) {
            event.preventDefault();
            onCommit?.(value);
          }
        }}
        inputMode={unit === "kg" ? "decimal" : "numeric"}
        autoComplete="off"
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        className="h-9 border-line-strong bg-glass pr-9 text-right tabular-nums"
      />
      <span
        className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-medium text-muted-foreground"
        aria-hidden
      >
        {unit === "kg" ? "kg" : "u"}
      </span>
    </div>
  );
}

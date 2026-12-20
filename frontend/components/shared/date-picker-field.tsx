"use client";

import { useState } from "react";
import { es } from "date-fns/locale";
import { CalendarDaysIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { formatDate, parseApiDate, toDateInputValue } from "@/lib/format";
import { cn } from "@/lib/utils";

interface DatePickerFieldProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  clearable?: boolean;
  invalid?: boolean;
  className?: string;
  triggerClassName?: string;
}

export function DatePickerField({
  id,
  value,
  onChange,
  placeholder = "Seleccionar fecha",
  clearable = true,
  invalid = false,
  className,
  triggerClassName,
}: DatePickerFieldProps) {
  const [open, setOpen] = useState(false);
  const selected = parseApiDate(value) ?? undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            aria-invalid={invalid || undefined}
            className={cn(
              "h-9 w-full min-w-0 justify-start gap-2 border-line-strong bg-glass px-3 font-normal hover:bg-hover",
              !value && "text-muted-foreground",
              triggerClassName,
            )}
          />
        }
      >
        <CalendarDaysIcon data-icon="inline-start" />
        <span className="whitespace-nowrap">
          {value ? formatDate(value) : placeholder}
        </span>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        collisionPadding={12}
        className={cn("w-auto p-0", className)}
      >
        <Calendar
          mode="single"
          locale={es}
          selected={selected}
          defaultMonth={selected}
          onSelect={(date) => {
            onChange(date ? toDateInputValue(date) : "");
            setOpen(false);
          }}
        />
        {clearable && value ? (
          <div className="border-t border-border p-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full justify-center"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              Quitar fecha
            </Button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

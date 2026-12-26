"use client";
import { useId } from "react";
import { cn } from "@/lib/utils";

interface Props {
  label: string;
  error?: string | undefined;
  hint?: string;
  className?: string;
  children: (a11y: { id: string; "aria-invalid": boolean; "aria-describedby": string | undefined }) => React.ReactNode;
}
/** Label, control, hint and error, wired together for screen readers. */
export function Field({ label, error, hint, className, children }: Props) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": note ? `${id}-note` : undefined })}
      {note && (
        <p id={`${id}-note`} className={cn("text-sm", error ? "text-red" : "text-soft")} role={error ? "alert" : undefined}>
          {note}
        </p>
      )}
    </div>
  );
}
export function Check({ label, className, ...props }: React.ComponentProps<"input"> & { label: React.ReactNode }) {
  return (
    <label className={cn("flex cursor-pointer items-center gap-2.5 py-1", className)}>
      <input type="checkbox" className="size-[1.15rem] shrink-0 accent-indigo" {...props} />
      <span>{label}</span>
    </label>
  );
}

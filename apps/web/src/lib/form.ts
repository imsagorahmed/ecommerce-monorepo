import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { ApiError, errorMessage } from "./api";

/** Puts the API's field errors next to their fields, and anything else in a toast. */
export function applyServerErrors<T extends FieldValues, C, O extends FieldValues | undefined>(form: UseFormReturn<T, C, O>, e: unknown) {
  const known = e instanceof ApiError ? Object.entries(e.fields).filter(([k]) => form.getFieldState(k as Path<T>) && k.split(".")[0]! in form.getValues()) : [];
  known.forEach(([k, message], i) => form.setError(k as Path<T>, { message }, { shouldFocus: i === 0 }));
  if (known.length === 0) toast.error(errorMessage(e));
}

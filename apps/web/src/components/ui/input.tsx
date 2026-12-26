import { cn } from "@/lib/utils";

export const control =
  "w-full rounded-[var(--radius)] border-2 border-line bg-white px-3 text-base text-ink placeholder:text-soft/80 hover:border-soft/60 disabled:bg-wash disabled:opacity-70 aria-invalid:border-red";
export const Input = ({ className, ...props }: React.ComponentProps<"input">) => <input className={cn(control, "h-11", className)} {...props} />;
export const Textarea = ({ className, ...props }: React.ComponentProps<"textarea">) => (
  <textarea className={cn(control, "min-h-28 py-2", className)} {...props} />
);
export const Select = ({ className, ...props }: React.ComponentProps<"select">) => <select className={cn(control, "h-11 pr-8", className)} {...props} />;

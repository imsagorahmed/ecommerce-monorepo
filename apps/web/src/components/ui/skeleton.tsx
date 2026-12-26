import { cn } from "@/lib/utils";
export const Skeleton = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div aria-hidden className={cn("animate-pulse rounded-[var(--radius)] bg-wash", className)} {...props} />
);

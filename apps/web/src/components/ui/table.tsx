import { cn } from "@/lib/utils";

export const Table = ({ className, ...props }: React.ComponentProps<"table">) => (
  <div className="overflow-x-auto">
    <table className={cn("w-full border-collapse text-left", className)} {...props} />
  </div>
);
export const Th = ({ className, ...props }: React.ComponentProps<"th">) => (
  <th scope="col" className={cn("border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap text-soft first:pl-0 last:pr-0", className)} {...props} />
);
export const Td = ({ className, ...props }: React.ComponentProps<"td">) => (
  <td className={cn("border-b px-3 py-3 align-middle first:pl-0 last:pr-0", className)} {...props} />
);

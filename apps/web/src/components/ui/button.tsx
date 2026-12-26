import { type VariantProps, cva } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-[var(--radius)] font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-[1.15em] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-indigo text-white hover:bg-indigo-deep",
        outline: "border-2 border-indigo bg-white text-indigo hover:bg-wash",
        ghost: "text-ink hover:bg-wash",
        danger: "border-2 border-red bg-white text-red hover:bg-red hover:text-white",
      },
      size: { default: "h-11 px-5", sm: "h-9 px-3.5 text-sm", lg: "h-14 px-8 text-lg", icon: "size-11" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);
type Props = React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean };
export function Button({ className, variant, size, asChild, type, ...props }: Props) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...(!asChild && { type: type ?? "button" })} {...props} />;
}

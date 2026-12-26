import { type VariantProps, cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badge = cva("inline-flex items-center rounded-[2px] px-2 py-0.5 text-sm font-medium whitespace-nowrap", {
  variants: {
    tone: {
      plain: "bg-wash text-ink",
      blue: "bg-[#dce4f6] text-indigo-deep",
      green: "bg-[#d6ecdf] text-[#12523a]",
      yellow: "bg-[#fbe9b3] text-[#5a4300]",
      red: "bg-[#f9dedc] text-[#96131f]",
    },
  },
  defaultVariants: { tone: "plain" },
});
export type Tone = NonNullable<VariantProps<typeof badge>["tone"]>;
export const Badge = ({ className, tone, ...props }: React.ComponentProps<"span"> & { tone?: Tone }) => (
  <span className={cn(badge({ tone }), className)} {...props} />
);

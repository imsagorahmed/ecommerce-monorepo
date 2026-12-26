"use client";
import { X } from "lucide-react";
import { Dialog as D } from "radix-ui";
import { cn } from "@/lib/utils";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

const sides = {
  center: "top-1/2 left-1/2 max-h-[90dvh] w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius)]",
  right: "inset-y-0 right-0 h-dvh w-[min(28rem,100vw)]",
  left: "inset-y-0 left-0 h-dvh w-[min(22rem,calc(100vw-3rem))]",
};
/** side="center" is a dialog; "left" and "right" are sheets. */
export function DialogContent({
  title,
  side = "center",
  className,
  children,
  ...props
}: React.ComponentProps<typeof D.Content> & { title: string; side?: keyof typeof sides }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-40 bg-ink/45" />
      <D.Content aria-describedby={undefined} className={cn("fixed z-50 flex flex-col bg-white", sides[side])} {...props}>
        <div className="flex items-center justify-between border-b-2 py-3 pr-3 pl-5">
          <D.Title className="text-xl">{title}</D.Title>
          <D.Close className="grid size-10 place-items-center rounded-[var(--radius)] hover:bg-wash" aria-label="Close">
            <X className="size-5" />
          </D.Close>
        </div>
        <div className={cn("grow overflow-y-auto p-5", className)}>{children}</div>
      </D.Content>
    </D.Portal>
  );
}

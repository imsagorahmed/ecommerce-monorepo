"use client";
import { Button } from "./ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "./ui/dialog";

interface Props extends Omit<React.ComponentProps<typeof Button>, "title"> {
  title: string;
  text: string;
  action: string;
  keep?: string;
  onConfirm: () => void;
}
/** A button that asks before doing something that can't be undone. */
export function ConfirmButton({ title, text, action, keep = "Go back", onConfirm, children, ...button }: Props) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="danger" {...button}>
          {children}
        </Button>
      </DialogTrigger>
      <DialogContent title={title}>
        <p className="text-lg">{text}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <DialogClose asChild>
            <Button variant="danger" onClick={onConfirm}>
              {action}
            </Button>
          </DialogClose>
          <DialogClose asChild>
            <Button variant="ghost">{keep}</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

"use client";
import { STORE_NAME } from "@repo/shared";
import { BarChart3, FolderTree, Menu, Package, ReceiptText, ScrollText, Star, TicketPercent, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { isStaff } from "@/stores/session";
import { signOut } from "../header";
import { RequireUser } from "../require-user";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "../ui/dialog";

const links = [
  ["/admin", "Overview", BarChart3],
  ["/admin/orders", "Orders", ReceiptText],
  ["/admin/products", "Products", Package],
  ["/admin/categories", "Categories", FolderTree],
  ["/admin/coupons", "Coupons", TicketPercent],
  ["/admin/users", "People", Users],
  ["/admin/reviews", "Reviews", Star],
] as const;

export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh p-4 lg:p-0">
      <RequireUser>
        {(user) =>
          !isStaff(user) ? (
            <div className="wrap py-24">
              <h1 className="text-4xl">This area is for store staff</h1>
              <Button asChild className="mt-6">
                <Link href="/">Go to the shop</Link>
              </Button>
            </div>
          ) : (
            <div className="lg:grid lg:min-h-dvh lg:grid-cols-[15rem_1fr]">
              <aside className="hidden border-r-2 bg-wash lg:block">
                <div className="sticky top-0 flex h-dvh flex-col p-5">
                  <Nav superAdmin={user.role === "SUPER_ADMIN"} />
                </div>
              </aside>
              <div className="mb-6 flex items-center justify-between border-b-2 pb-3 lg:hidden">
                <span className="font-display text-xl font-bold">{STORE_NAME} admin</span>
                <Dialog>
                  <DialogTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label="Menu">
                      <Menu />
                    </Button>
                  </DialogTrigger>
                  <DialogContent side="left" title="Menu" className="flex flex-col">
                    <Nav superAdmin={user.role === "SUPER_ADMIN"} inSheet />
                  </DialogContent>
                </Dialog>
              </div>
              <main className="min-w-0 pb-20 lg:px-10 lg:pt-8">
                <div className="mx-auto max-w-[72rem]">{children}</div>
              </main>
            </div>
          )
        }
      </RequireUser>
    </div>
  );
}
function Nav({ superAdmin, inSheet }: { superAdmin: boolean; inSheet?: boolean }) {
  const path = usePathname();
  const all = [...links, ...(superAdmin ? ([["/admin/activity", "Activity log", ScrollText]] as const) : [])];
  return (
    <>
      {!inSheet && (
        <Link href="/admin" className="mb-6 font-display text-2xl font-extrabold [font-stretch:120%]">
          {STORE_NAME}
        </Link>
      )}
      <nav className="grid gap-1" aria-label="Admin">
        {all.map(([href, label, Icon]) => {
          const active = href === "/admin" ? path === href : path.startsWith(href);
          const link = (
            <Link href={href} aria-current={active ? "page" : undefined} className={cn("flex items-center gap-3 rounded-[var(--radius)] px-3 py-2.5", active ? "bg-indigo text-white" : "hover:bg-line/50")}>
              <Icon className="size-5" /> {label}
            </Link>
          );
          return inSheet ? <DialogClose key={href} asChild>{link}</DialogClose> : <div key={href}>{link}</div>;
        })}
      </nav>
      <div className="mt-auto grid gap-2 px-3 pt-6">
        <Link href="/" className="link justify-self-start">
          View the shop
        </Link>
        <button type="button" className="link justify-self-start" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    </>
  );
}

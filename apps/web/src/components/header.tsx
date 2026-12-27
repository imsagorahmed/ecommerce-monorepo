"use client";
import { type CategoryDto, type ProductCardDto, STORE_NAME, formatMoney } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { Heart, Menu, Search, ShoppingBag, User } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { useCart, useDebounced } from "@/lib/hooks";
import { becomeGuest, isStaff, useSession } from "@/stores/session";
import { setCartOpen, setCoupon } from "@/stores/ui";
import { announceSignOut } from "./providers";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "./ui/dialog";

const iconButton = "relative grid size-11 place-items-center rounded-[var(--radius)] hover:bg-wash [&_svg]:size-[1.4rem]";

export async function signOut() {
  try {
    await api.logout();
    announceSignOut();
    setCoupon(null);
    becomeGuest();
  } catch (e) {
    toast.error(errorMessage(e));
  }
}

export function Header({ categories }: { categories: CategoryDto[] }) {
  const { data: cart } = useCart();
  const count = cart?.lines.reduce((n, l) => n + l.quantity, 0) ?? 0;
  return (
    <header className="sticky top-0 z-30 border-b bg-white">
      <div className="wrap flex h-[4.75rem] items-center gap-2 lg:gap-9">
        <Dialog>
          <DialogTrigger className={`${iconButton} -ml-2 lg:hidden`} aria-label="Menu">
            <Menu />
          </DialogTrigger>
          <DialogContent side="left" title="Shop">
            <nav className="grid gap-1 text-lg">
              {[{ name: "Everything", href: "/products" }, ...categories.map((c) => ({ name: c.name, href: `/products?category=${c.slug}` })), { name: "On sale", href: "/products?onSale=true" }].map((l) => (
                <DialogClose key={l.href} asChild>
                  <Link href={l.href} className="border-b py-3">
                    {l.name}
                  </Link>
                </DialogClose>
              ))}
            </nav>
          </DialogContent>
        </Dialog>
        <Link href="/" className="sewn bg-ink px-5 py-2 font-display text-xl leading-none font-bold tracking-tight text-white [font-stretch:122%]">
          {STORE_NAME}
        </Link>
        <nav aria-label="Categories" className="hidden items-center gap-6 lg:flex">
          {categories.map((c) => (
            <Link key={c.id} href={`/products?category=${c.slug}`} className="link decoration-transparent">
              {c.name}
            </Link>
          ))}
          <Link href="/products?onSale=true" className="link text-red decoration-transparent">
            Sale
          </Link>
        </nav>
        <SearchBox className="ml-auto hidden w-56 xl:block 2xl:w-72" />
        <div className="ml-auto flex xl:ml-0">
          <Dialog>
            <DialogTrigger className={`${iconButton} xl:hidden`} aria-label="Search">
              <Search />
            </DialogTrigger>
            <DialogContent title="Search" className="min-h-80">
              <SearchBox autoFocus />
            </DialogContent>
          </Dialog>
          <Link href="/wishlist" className={`${iconButton} hidden sm:grid`} aria-label="Wishlist">
            <Heart />
          </Link>
          <AccountMenu />
          <button type="button" className={iconButton} onClick={() => setCartOpen(true)} aria-label={`Cart, ${count} ${count === 1 ? "item" : "items"}`}>
            <ShoppingBag />
            {count > 0 && <span className="absolute top-0.5 right-0 min-w-5 rounded-full bg-red px-1 text-center text-xs leading-5 font-semibold text-white">{count}</span>}
          </button>
        </div>
      </div>
    </header>
  );
}

function AccountMenu() {
  const { status, user } = useSession();
  const router = useRouter();
  if (status !== "user" || !user)
    return (
      <Link href="/login" className={iconButton} aria-label="Sign in">
        <User />
      </Link>
    );
  const item = "block cursor-pointer px-4 py-2.5 outline-none data-[highlighted]:bg-wash";
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger className={iconButton} aria-label="Your account">
        <User />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className="z-50 w-60 rounded-[var(--radius)] border-2 border-ink bg-white py-1">
          <DropdownMenu.Label className="truncate border-b px-4 py-2.5 font-medium">{user.name}</DropdownMenu.Label>
          {[...(isStaff(user) ? [["Store admin", "/admin"]] : []), ["Orders", "/orders"], ["Wishlist", "/wishlist"], ["Details and security", "/account"]].map(([label, href]) => (
            <DropdownMenu.Item key={href} asChild>
              <Link href={href!} className={item}>
                {label}
              </Link>
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Item className={`${item} border-t`} onSelect={() => void signOut().then(() => router.push("/"))}>
            Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function SearchBox({ className, autoFocus }: { className?: string; autoFocus?: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLFormElement>(null);
  const term = useDebounced(q.trim());
  const { data, isFetching } = useQuery({
    queryKey: ["public", "suggest", term],
    queryFn: () => api.page<ProductCardDto>(`/products?pageSize=5&q=${encodeURIComponent(term)}`),
    enabled: term.length >= 2,
    staleTime: 60_000,
  });
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) {
    setLastPath(path);
    setOpen(false);
  }
  useEffect(() => {
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  const show = open && q.trim().length >= 2 && term.length >= 2;
  return (
    <form
      ref={box}
      role="search"
      className={`relative ${className ?? ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        if (!q.trim()) return;
        setOpen(false);
        router.push(`/products?q=${encodeURIComponent(q.trim())}`);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && show) {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <Search className="pointer-events-none absolute top-3 left-3 size-5 text-soft" aria-hidden />
      <input
        type="search"
        aria-label="Search products"
        placeholder="Search products"
        autoFocus={autoFocus}
        maxLength={100}
        value={q}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        className="h-11 w-full rounded-[var(--radius)] bg-wash pr-3 pl-10 placeholder:text-soft"
      />
      {show && (
        <div className="absolute inset-x-0 top-full z-40 mt-2 rounded-[var(--radius)] border-2 border-ink bg-white" aria-busy={isFetching}>
          {data?.data.map((p) => (
            <Link key={p.id} href={`/products/${p.slug}`} className="flex items-center gap-3 border-b p-2 hover:bg-wash" onClick={() => setOpen(false)}>
              {p.image && <img src={p.image.url} alt="" className="h-14 w-11 object-cover" />}
              <span className="min-w-0 grow truncate">{p.name}</span>
              <span className="pr-1 font-medium">{formatMoney(p.price)}</span>
            </Link>
          ))}
          <p role="status" className="px-3 py-2.5 text-soft">
            {!data ? "Searching" : data.meta.total === 0 ? `Nothing matches “${term}”. Try a shorter word.` : <button type="submit" className="link text-ink">See all {data.meta.total} results</button>}
          </p>
        </div>
      )}
    </form>
  );
}

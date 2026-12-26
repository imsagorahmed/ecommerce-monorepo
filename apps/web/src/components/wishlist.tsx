"use client";
import { errorMessage } from "@/lib/api";
import { useWishlist } from "@/lib/hooks";
import { ProductCard } from "./product-card";
import { RequireUser } from "./require-user";
import { Skeleton } from "./ui/skeleton";

export const Wishlist = () => <RequireUser>{() => <Items />}</RequireUser>;
function Items() {
  const { data, error } = useWishlist();
  if (error) return <p className="text-red">{errorMessage(error)}</p>;
  if (!data) return <Skeleton className="h-64" />;
  if (data.length === 0) return <p className="text-lg">Nothing saved yet. Press the heart on a product to keep it here.</p>;
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
      {data.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  );
}

"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { type ReviewDto, type ReviewEligibilityDto, type ReviewInput, reviewSchema } from "@repo/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { applyServerErrors } from "@/lib/form";
import { cn, formatDate } from "@/lib/utils";
import { useSession } from "@/stores/session";
import { Stars } from "./product-card";
import { Button } from "./ui/button";
import { Field } from "./ui/field";
import { Input, Textarea } from "./ui/input";
import { Skeleton } from "./ui/skeleton";

export function Reviews({ slug, average, count }: { slug: string; average: number; count: number }) {
  const signedIn = useSession((s) => s.status === "user");
  const list = useInfiniteQuery({
    queryKey: ["public", "reviews", slug],
    queryFn: ({ pageParam }) => api.page<ReviewDto>(`/products/${slug}/reviews?page=${pageParam}`),
    initialPageParam: 1,
    getNextPageParam: ({ meta }) => (meta.page < meta.totalPages ? meta.page + 1 : undefined),
  });
  const { data: may } = useQuery({ queryKey: ["eligibility", slug], queryFn: () => api.get<ReviewEligibilityDto>(`/products/${slug}/reviews/eligibility`), enabled: signedIn });
  const reviews = list.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <section id="reviews" className="mt-20 scroll-mt-28 border-t-2 pt-10" aria-labelledby="reviews-title">
      <h2 id="reviews-title" className="text-3xl">
        Reviews
      </h2>
      <div className="mt-6 grid gap-10 lg:grid-cols-[18rem_1fr] lg:gap-16">
        <div>
          {count > 0 && (
            <p className="flex items-center gap-3">
              <span className="font-display text-6xl leading-none font-bold">{average.toFixed(1)}</span>
              <span>
                <Stars value={average} />
                <span className="block text-soft">
                  {count} {count === 1 ? "review" : "reviews"}
                </span>
              </span>
            </p>
          )}
          <p className="mt-4 text-soft">
            {may?.reason === "ALREADY_REVIEWED" ? "You've reviewed this product. Thank you." : "Only people who received this product can review it."}
          </p>
        </div>
        <div>
          {may?.canReview && <ReviewForm slug={slug} />}
          {list.isPending ? (
            <Skeleton className="h-32" />
          ) : list.isError ? (
            <p className="text-red">{errorMessage(list.error)}</p>
          ) : reviews.length === 0 ? (
            <p className="text-lg">No reviews yet.</p>
          ) : (
            <ul>
              {reviews.map((r) => (
                <li key={r.id} className="border-b py-6 first:pt-0">
                  <Stars value={r.rating} />
                  <h3 className="mt-2 font-sans text-lg font-semibold tracking-normal [font-stretch:100%]">{r.title}</h3>
                  <p className="mt-1 max-w-prose break-words whitespace-pre-line">{r.body}</p>
                  <p className="mt-2 text-soft">
                    {r.author}, {formatDate(r.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {list.hasNextPage && (
            <Button variant="outline" className="mt-6" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
              Show more reviews
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
function ReviewForm({ slug }: { slug: string }) {
  const qc = useQueryClient();
  const router = useRouter();
  const form = useForm<ReviewInput>({ resolver: zodResolver(reviewSchema), defaultValues: { rating: 0, title: "", body: "" } });
  const { errors } = form.formState;
  const save = useMutation({
    mutationFn: (v: ReviewInput) => api.post(`/products/${slug}/reviews`, v),
    onSuccess: async () => {
      toast.success("Review published");
      await Promise.all([qc.invalidateQueries({ queryKey: ["public", "reviews", slug] }), qc.invalidateQueries({ queryKey: ["eligibility", slug] })]);
      router.refresh();
    },
    onError: (e) => applyServerErrors(form, e),
  });
  return (
    <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate className="mb-10 grid gap-4 bg-wash p-6">
      <h3 className="text-xl">How is it?</h3>
      <Controller
        control={form.control}
        name="rating"
        render={({ field }) => (
          <fieldset>
            <legend className="font-medium">Your rating</legend>
            <div className="mt-1 flex">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" className="p-1" aria-label={`${n} ${n === 1 ? "star" : "stars"}`} aria-pressed={field.value === n} onClick={() => field.onChange(n)}>
                  <Star className={cn("size-8", n <= field.value ? "fill-yellow text-[#b88a0b]" : "text-soft/60")} />
                </button>
              ))}
            </div>
            {errors.rating && (
              <p role="alert" className="text-sm text-red">
                Choose a rating
              </p>
            )}
          </fieldset>
        )}
      />
      <Field label="In a few words" error={errors.title?.message}>
        {(a) => <Input {...a} {...form.register("title")} />}
      </Field>
      <Field label="Your review" error={errors.body?.message}>
        {(a) => <Textarea {...a} {...form.register("body")} />}
      </Field>
      <Button type="submit" className="justify-self-start" disabled={save.isPending}>
        Publish review
      </Button>
    </form>
  );
}

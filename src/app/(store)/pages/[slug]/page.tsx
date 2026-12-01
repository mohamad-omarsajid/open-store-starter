import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPage, listPageSlugs } from "@/server/pages/cached";

type Params = Promise<{ slug: string }>;

/** Pages are made in the admin at any time, so this route renders on request. */
export const instant = false;

/** Existing pages are pre-built; new ones render on first visit. */
export async function generateStaticParams() {
  return (await listPageSlugs()).map((slug) => ({ slug }));
}

/** SEO title and description set per page in /admin → Online store → Pages. */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const page = await getPage((await params).slug);
  if (!page) return {};
  return { title: page.seoTitle || page.title, description: page.seoDescription || undefined };
}

/** Owner-made pages (About us, FAQ, Delivery info…): title and plain-text paragraphs. */
export default async function OwnerPage({ params }: { params: Params }) {
  const page = await getPage((await params).slug);
  if (!page) notFound();
  return (
    <article className="mx-auto max-w-[720px] px-4 pb-10 pt-10 sm:px-6 sm:pt-14">
      <h1 className="font-display text-[clamp(1.9rem,4.5vw,3rem)] font-semibold leading-tight tracking-[-0.02em]">{page.title}</h1>
      <div className="mt-6 space-y-4 text-[16px] leading-relaxed text-ink/80">
        {page.paragraphs.map((para, i) => (
          <p key={i} className="whitespace-pre-line">
            {para}
          </p>
        ))}
      </div>
    </article>
  );
}

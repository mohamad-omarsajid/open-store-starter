"use client";

import { createContext, useContext } from "react";
import { siteDefaults, type SiteConfig } from "@/config/site";
import type { Taxonomy } from "./site-data";

type SiteValue = { site: SiteConfig; taxonomy: Taxonomy };

const Ctx = createContext<SiteValue>({ site: siteDefaults, taxonomy: { departments: [], categories: [], ranges: [] } });

/** Gives client components the editable site config and the taxonomy loaded on the server. */
export function SiteProvider({ value, children }: { value: SiteValue; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useSite = () => useContext(Ctx).site;
export const useTaxonomy = () => useContext(Ctx).taxonomy;

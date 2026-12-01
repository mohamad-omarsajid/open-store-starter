import type { SiteConfig } from "@/config/site";

/**
 * Runs before first paint (server-rendered inline script, so it never runs on
 * client renders): hides the opening animation when it was already shown this
 * visit ("once per visit"), so returning to the shop doesn't flash it.
 */
export function IntroGate({ intro }: { intro: SiteConfig["intro"] }) {
  if (!intro.enabled || intro.showOn !== "session") return null;
  const js = `try{if(sessionStorage.getItem("store:intro-seen"))document.documentElement.dataset.introSkip="1"}catch(e){}`;
  return <script dangerouslySetInnerHTML={{ __html: js }} />;
}

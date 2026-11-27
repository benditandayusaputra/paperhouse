"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

type Phase = { from: string } | null;

function isInternalNavigation(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  const anchor = (event.target as Element | null)?.closest("a");
  if (!anchor || anchor.hasAttribute("download")) return false;
  if (anchor.target && anchor.target !== "_self") return false;
  const url = new URL(anchor.href, window.location.href);
  if (url.origin !== window.location.origin || url.pathname.startsWith("/api/")) return false;
  return url.pathname !== window.location.pathname || url.search !== window.location.search;
}

export function RouteProgress() {
  const key = `${usePathname()}?${useSearchParams().toString()}`;
  const [phase, setPhase] = useState<Phase>(null);

  useEffect(() => {
    const here = () => `${window.location.pathname}?${window.location.search.slice(1)}`;
    const start = (event?: MouseEvent) => {
      if (event && !isInternalNavigation(event)) return;
      setPhase({ from: here() });
    };
    const onPop = () => start();
    document.addEventListener("click", start, true);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("click", start, true);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  const done = phase !== null && phase.from !== key;

  useEffect(() => {
    if (!phase) return;
    const timer = setTimeout(() => setPhase(null), done ? 300 : 10_000);
    return () => clearTimeout(timer);
  }, [phase, done]);

  if (!phase) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px]">
      <div
        className={cn(
          "h-full bg-paper-blue",
          done
            ? "w-full opacity-0 transition-[width,opacity] duration-300 ease-standard"
            : "animate-[route-progress_8s_cubic-bezier(0.1,0.7,0.2,1)_forwards]",
        )}
      />
    </div>
  );
}

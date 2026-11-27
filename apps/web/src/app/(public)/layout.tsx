import { Info } from "lucide-react";
import { BrandMark } from "@/components/layout/brand";
import { PubBar } from "@/components/layout/pub-bar";
import { ScrollReveal } from "@/components/layout/scroll-reveal";
import { Badge } from "@/components/ui/badge";

export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <PubBar />
      <ScrollReveal />
      <div className="flex flex-1 flex-col">{children}</div>
      <footer className="border-t border-border bg-canvas">
        <div className="mx-auto flex max-w-content flex-col gap-4 px-4 py-8 md:flex-row md:items-center md:justify-between md:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <BrandMark className="size-7" />
            <span className="text-body-sm font-semibold text-ink-navy">PaperHouse</span>
            <span className="text-body-sm text-text-muted">
              by team AICE - Braga · STACK 2026, Case 1: Smarter Campus and Learning
            </span>
          </div>
          <Badge status="draft" icon={Info} className="self-start md:self-auto">
            Demo uses synthetic data
          </Badge>
        </div>
      </footer>
    </div>
  );
}

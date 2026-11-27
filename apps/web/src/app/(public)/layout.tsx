import { PubBar } from "@/components/layout/pub-bar";
import { ScrollReveal } from "@/components/layout/scroll-reveal";
import { PublicFooter } from "./public-footer";

export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <PubBar />
      <ScrollReveal />
      <div className="flex flex-1 flex-col">{children}</div>
      <PublicFooter />
    </div>
  );
}

import { PubBar } from "@/components/layout/pub-bar";

export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <PubBar />
      <div className="flex flex-1 flex-col">{children}</div>
      <footer className="border-t border-border bg-surface px-4 py-6 text-center text-body-sm text-text-muted">
        Demo uses synthetic data.
      </footer>
    </div>
  );
}

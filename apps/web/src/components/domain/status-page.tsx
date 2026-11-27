import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { VerificationSeal } from "./verification-seal";

type StatusPageProps = {
  icon: LucideIcon;
  code: string;
  title: string;
  children: ReactNode;
  actions: ReactNode;
};

export function StatusPage({ icon, code, title, children, actions }: StatusPageProps) {
  return (
    <main id="main" className="dotgrid grid flex-1 place-items-center bg-canvas px-4 py-12">
      <div className="flex max-w-[520px] flex-col items-center gap-6 text-center">
        <VerificationSeal size="lg" icon={icon} />
        <span className="font-mono text-mono text-text-muted">{code}</span>
        <h1 className="text-h2 md:text-h1">{title}</h1>
        <p className="text-text-muted">{children}</p>
        <div className="flex flex-wrap justify-center gap-3">{actions}</div>
      </div>
    </main>
  );
}

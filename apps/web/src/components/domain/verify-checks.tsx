import { Ban, CircleCheck, CircleHelp, CircleX } from "lucide-react";
import type { Schemas } from "@/lib/api/types";
import { cn } from "@/lib/cn";

type VerifyCheck = Schemas["VerifyCheck"];

function CheckIcon({ check }: { check: VerifyCheck }) {
  const props = { size: 20, strokeWidth: 1.75, className: "mt-0.5 shrink-0" } as const;
  if (check.result === "pass") {
    return (
      <CircleCheck
        aria-label="Passed"
        {...props}
        className={cn(props.className, "text-verified")}
      />
    );
  }
  if (check.result === "skipped") {
    return (
      <CircleHelp
        aria-label="Not checked"
        {...props}
        className={cn(props.className, "text-text-muted")}
      />
    );
  }
  const Icon = check.key === "linkActive" ? Ban : CircleX;
  return <Icon aria-label="Failed" {...props} className={cn(props.className, "text-returned")} />;
}

export function VerifyChecks({ checks, className }: { checks: VerifyCheck[]; className?: string }) {
  const allPassed = checks.every((c) => c.result === "pass");
  return (
    <section
      aria-labelledby="verify-checks"
      className={cn(
        "flex flex-col gap-3 rounded-card border border-border bg-surface p-6",
        className,
      )}
    >
      <h2 id="verify-checks" className="text-h3">
        {allPassed ? "Checks passed" : "Checks"}
      </h2>
      <ul className="flex flex-col gap-3">
        {checks.map((check) => (
          <li key={check.key} className="flex items-start gap-3">
            <CheckIcon check={check} />
            <div className="flex flex-col">
              <span className="text-body-sm font-semibold">{check.title}</span>
              <span className="text-body-sm text-text-muted">{check.detail}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

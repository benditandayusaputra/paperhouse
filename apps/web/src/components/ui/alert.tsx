import { cva, type VariantProps } from "class-variance-authority";
import { CircleCheck, Clock, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

const alertVariants = cva("flex items-start gap-3 rounded-control p-3 text-body-sm text-text", {
  variants: {
    tone: {
      info: "bg-blue-100 [&>svg]:text-paper-blue",
      success: "bg-verified-bg [&>svg]:text-verified",
      warning: "bg-pending-bg [&>svg]:text-pending",
      error: "bg-returned-bg [&>svg]:text-returned",
    },
  },
  defaultVariants: { tone: "info" },
});

const icons: Record<NonNullable<AlertProps["tone"]>, LucideIcon> = {
  info: Info,
  success: CircleCheck,
  warning: Clock,
  error: TriangleAlert,
};

type AlertProps = Omit<ComponentProps<"div">, "title"> &
  VariantProps<typeof alertVariants> & {
    title?: ReactNode;
    icon?: LucideIcon;
    action?: ReactNode;
  };

export function Alert({ tone, title, icon, action, className, children, ...props }: AlertProps) {
  const Icon = icon ?? icons[tone ?? "info"];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(alertVariants({ tone }), className)}
      {...props}
    >
      <Icon aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
      <div className="flex min-w-0 grow flex-col gap-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div>{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

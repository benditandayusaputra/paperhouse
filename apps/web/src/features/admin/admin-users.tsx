"use client";

import { Search, Users } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { errorCode } from "@/lib/api/errors";
import { formatDate } from "@/lib/format";
import { useT, type T } from "@/i18n/i18n";
import { useAdminUsers, type AdminUser } from "./queries";
import { DataTable, Pagination, TableLoading } from "./table";

const pageSize = 20;

function initialsOf(name: string) {
  const letters = name
    .split(/\s+/)
    .map((w) => w[0])
    .filter((c) => c && c === c.toUpperCase() && /\p{L}/u.test(c));
  return (
    (letters.length > 2 ? letters.slice(-2) : letters).join("") || name.slice(0, 1).toUpperCase()
  );
}

function roles(t: T, u: AdminUser) {
  const c = u.capabilities;
  return (
    [c.student && t("Student"), c.owner && t("Owner"), c.admin && t("Admin")]
      .filter(Boolean)
      .join(", ") || t("Not onboarded")
  );
}

export function AdminUsers() {
  const t = useT();
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const q = search.get("q") ?? "";
  const page = Math.max(1, Number(search.get("page")) || 1);
  const users = useAdminUsers(q, page, pageSize);

  const href = (next: { q?: string; page?: number }) => {
    const params = new URLSearchParams();
    const nq = next.q ?? q;
    if (nq) params.set("q", nq);
    if ((next.page ?? 1) > 1) params.set("page", String(next.page));
    const query = params.toString();
    return `${pathname}${query ? `?${query}` : ""}`;
  };

  let body: ReactNode;
  if (users.isPending) body = <TableLoading label={t("Loading users")} />;
  else if (users.isError)
    body = (
      <ErrorState
        title={t("We could not load users")}
        description={t("Check your connection and try again.")}
        code={errorCode("ADM", users.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => users.refetch()}>
            {t("Try again")}
          </Button>
        }
      />
    );
  else if (users.data.data.length === 0)
    body = (
      <EmptyState
        icon={Users}
        title={q ? t("No users match your search") : t("No users yet")}
        description={
          q
            ? t("Try a name or part of an email address.")
            : t("People appear here after their first sign-in.")
        }
      />
    );
  else
    body = (
      <>
        <DataTable
          className="min-w-[760px]"
          caption={t("Users")}
          columns={[t("Name"), t("Email"), t("Roles"), t("Joined"), t("Status")]}
          rows={users.data.data.map((u) => ({
            key: u.id,
            cells: [
              <span key="n" className="flex items-center gap-3 font-medium text-ink-navy">
                <Avatar initials={initialsOf(u.name)} src={u.avatarUrl} />
                {u.name}
              </span>,
              <span key="e" className="font-mono text-mono">
                {u.email}
              </span>,
              roles(t, u),
              formatDate(u.createdAt),
              u.deletionRequested ? (
                <Badge key="s" status="returned">
                  {t("Deletion requested")}
                </Badge>
              ) : (
                <span key="s" className="text-text-muted">
                  {t("Active")}
                </span>
              ),
            ],
          }))}
        />
        <Pagination
          page={page}
          pageSize={pageSize}
          total={users.data.meta.total}
          noun={t("users")}
          href={(p) => href({ page: p })}
        />
      </>
    );

  return (
    <div className="flex max-w-content flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 md:text-h1">{t("Users")}</h1>
        <span className="text-text-muted">
          {t("Everyone who signed in with a campus account. Deletion requests are marked.")}
        </span>
      </div>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          const value = new FormData(e.currentTarget).get("q");
          router.replace(href({ q: typeof value === "string" ? value.trim() : "" }));
        }}
        className="flex max-w-md items-center gap-2"
      >
        <label htmlFor="user-search" className="sr-only">
          {t("Search users")}
        </label>
        <Input
          id="user-search"
          name="q"
          type="search"
          defaultValue={q}
          placeholder={t("Search name or email")}
        />
        <Button type="submit" variant="secondary" aria-label={t("Search")}>
          <Search aria-hidden size={20} strokeWidth={1.75} />
        </Button>
      </form>
      {body}
    </div>
  );
}

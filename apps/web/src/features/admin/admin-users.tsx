"use client";

import { Search, Users } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { errorCode } from "@/lib/api/errors";
import { formatDate } from "@/lib/format";
import { useAdminUsers, type AdminUser } from "./queries";
import { DataTable, Pagination, TableLoading } from "./table";

const pageSize = 20;

function roles(u: AdminUser) {
  const c = u.capabilities;
  return (
    [c.student && "Student", c.owner && "Owner", c.admin && "Admin"].filter(Boolean).join(", ") ||
    "Not onboarded"
  );
}

export function AdminUsers() {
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
  if (users.isPending) body = <TableLoading label="Loading users" />;
  else if (users.isError)
    body = (
      <ErrorState
        title="We could not load users"
        description="Check your connection and try again."
        code={errorCode("ADM", users.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => users.refetch()}>
            Try again
          </Button>
        }
      />
    );
  else if (users.data.data.length === 0)
    body = (
      <EmptyState
        icon={Users}
        title={q ? "No users match your search" : "No users yet"}
        description={
          q
            ? "Try a name or part of an email address."
            : "People appear here after their first sign-in."
        }
      />
    );
  else
    body = (
      <>
        <DataTable
          className="min-w-[760px]"
          caption="Users"
          columns={["Name", "Email", "Roles", "Joined", "Status"]}
          rows={users.data.data.map((u) => ({
            key: u.id,
            cells: [
              <span key="n" className="font-medium text-ink-navy">
                {u.name}
              </span>,
              <span key="e" className="font-mono text-mono">
                {u.email}
              </span>,
              roles(u),
              formatDate(u.createdAt),
              u.deletionRequested ? (
                <Badge key="s" status="returned">
                  Deletion requested
                </Badge>
              ) : (
                <span key="s" className="text-text-muted">
                  Active
                </span>
              ),
            ],
          }))}
        />
        <Pagination
          page={page}
          pageSize={pageSize}
          total={users.data.meta.total}
          noun="users"
          href={(p) => href({ page: p })}
        />
      </>
    );

  return (
    <div className="flex max-w-content flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 md:text-h1">Users</h1>
        <span className="text-text-muted">
          Everyone who signed in with a campus account. Deletion requests are marked.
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
          Search users
        </label>
        <Input
          id="user-search"
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Search name or email"
        />
        <Button type="submit" variant="secondary" aria-label="Search">
          <Search aria-hidden size={20} strokeWidth={1.75} />
        </Button>
      </form>
      {body}
    </div>
  );
}

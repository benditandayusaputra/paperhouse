import { notFound } from "next/navigation";
import { connection } from "next/server";
import { serverApi } from "@/lib/api/server";

function missing(status: number) {
  return status === 404 || status === 422;
}

export async function getPublicPortfolio(slug: string) {
  await connection();
  const { data, response } = await serverApi().GET("/public/portfolios/{slug}", {
    params: { path: { slug } },
  });
  if (missing(response.status)) notFound();
  if (!data) throw new Error(`GET /public/portfolios/${slug} answered ${response.status}`);
  return data.data;
}

export async function getVerifyResult(slug: string) {
  await connection();
  const { data, response } = await serverApi().GET("/public/verify/{slug}", {
    params: { path: { slug } },
  });
  if (missing(response.status)) notFound();
  if (!data) throw new Error(`GET /public/verify/${slug} answered ${response.status}`);
  return data.data;
}

import createClient from "openapi-fetch";
import type { paths } from "./schema";

export function serverApi() {
  const base = process.env.API_INTERNAL_URL ?? "http://localhost:8080";
  return createClient<paths>({ baseUrl: `${base}/api/v1`, cache: "no-store" });
}

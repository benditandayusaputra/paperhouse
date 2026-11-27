import { admin } from "./admin";
import { agreements } from "./agreements";
import { applications } from "./applications";
import { common } from "./common";
import { logbook } from "./logbook";
import { projects } from "./projects";
import { publicPages } from "./public";

export const id: Record<string, string> = {
  ...common,
  ...publicPages,
  ...projects,
  ...applications,
  ...agreements,
  ...logbook,
  ...admin,
};

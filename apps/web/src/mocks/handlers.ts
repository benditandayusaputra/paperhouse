import { handlers as admin } from "./handlers/admin";
import { handlers as agreements } from "./handlers/agreements";
import { handlers as applications } from "./handlers/applications";
import { handlers as consent } from "./handlers/consent";
import { handlers as core } from "./handlers/core";
import { handlers as funding } from "./handlers/funding";
import { handlers as logbook } from "./handlers/logbook";
import { handlers as paste } from "./handlers/paste";
import { handlers as portfolio } from "./handlers/portfolio";
import { handlers as projects } from "./handlers/projects";

export const handlers = [
  ...core,
  ...projects,
  ...applications,
  ...agreements,
  ...logbook,
  ...portfolio,
  ...admin,
  ...paste,
  ...consent,
  ...funding,
];

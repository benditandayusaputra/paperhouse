import type { PublicProject } from "@/components/domain/project-body";
import type { OwnerProject } from "./queries";

export function toPublicPreview(project: OwnerProject, campus?: string): PublicProject {
  const of = (type: string) => project.needs.filter((need) => need.type === type);
  const sum = (values: (number | undefined)[]) =>
    values.reduce<number>((total, n) => total + (n ?? 0), 0);
  const informants = of("informant");
  const resources = of("resources");
  return {
    id: project.id,
    slug: project.slug,
    title: project.title,
    abstract: project.abstract,
    status: project.status,
    faculty: project.faculty,
    campus,
    program: project.program,
    startDate: project.startDate,
    endDate: project.endDate,
    owner: project.owner,
    needs: project.needs,
    summary: {
      assistantSlots: sum(of("assistant").map((n) => (n.slots ?? 0) - n.filledSlots)),
      informantsOpen: sum(
        informants.map((n) => (n.informantTarget ?? 0) - (n.informantConsented ?? 0)),
      ),
      informantsTarget: sum(informants.map((n) => n.informantTarget)),
      resourcesOffered: sum(resources.map((n) => n.resourceQtyOffered)),
      resourcesNeeded: sum(resources.map((n) => n.resourceQtyNeeded)),
    },
  };
}

import { AgreementList } from "@/features/agreements/agreement-list";

export const instant = false;

export default function StudentAgreementsPage() {
  return <AgreementList as="student" />;
}

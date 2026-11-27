import { AgreementList } from "@/features/agreements/agreement-list";

export const instant = false;

export default function OwnerAgreementsPage() {
  return <AgreementList as="owner" />;
}

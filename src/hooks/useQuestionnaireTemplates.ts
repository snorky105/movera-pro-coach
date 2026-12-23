import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import type { AssignmentType } from "@/lib/assignments";
import { fetchQuestionnaireTemplates, questionnaireTemplatesKey } from "@/lib/questionnaires";

/** I questionari preparati dal professionista connesso, per il ruolo in uso. */
export function useQuestionnaireTemplates() {
  const { user, activeRole } = useAuth();
  const type: AssignmentType = activeRole === "nutrizionista" ? "nutrition" : "coaching";
  const query = useQuery({
    queryKey: questionnaireTemplatesKey(user?.id, type),
    queryFn: () => fetchQuestionnaireTemplates(type),
    enabled: !!user,
  });
  return { ...query, type };
}

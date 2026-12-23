import { useMutation } from "@tanstack/react-query";
import { FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { pdfBrand } from "@/lib/brand";
import { deliverFile } from "@/lib/download";
import type { PdfInfo } from "@/lib/planPdf";
import { unwrap } from "@/lib/query";

type Props = {
  plan: { title: string; created_by: string | null };
  athleteId: string;
  build: (pdf: typeof import("@/lib/planPdf"), info: PdfInfo) => Blob;
};

const fileName = (title: string) =>
  `${title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "piano"}.pdf`;

/** Il PDF porta il marchio di chi ha scritto il piano, non di chi lo scarica. */
export function PdfButton({ plan, athleteId, build }: Props) {
  const create = useMutation({
    mutationFn: async () => {
      const [pdf, brand, profile] = await Promise.all([
        import("@/lib/planPdf"),
        pdfBrand(plan.created_by ?? undefined),
        supabase.from("profiles").select("full_name").eq("id", athleteId).maybeSingle(),
      ]);
      await deliverFile(build(pdf, { athlete: unwrap(profile)?.full_name ?? "", brand }), fileName(plan.title));
    },
    onSuccess: () => toast({ title: "PDF pronto" }),
    onError: (e) => toast({ title: "PDF non creato", description: e.message, variant: "destructive" }),
  });
  return (
    <Button size="sm" variant="outline" className="gap-1.5" disabled={create.isPending} onClick={() => create.mutate()}>
      <FileDown className="h-4 w-4" /> {create.isPending ? "Preparo..." : "Scarica PDF"}
    </Button>
  );
}

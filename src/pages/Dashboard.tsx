import { useAuth } from "@/hooks/useAuth";
import { CoachDashboard } from "./dashboards/CoachDashboard";
import { AthleteDashboard } from "./dashboards/AthleteDashboard";
import { NutritionistDashboard } from "./dashboards/NutritionistDashboard";
import { Skeleton } from "@/components/ui/skeleton";

export default function Dashboard() {
  const { fullName, user, role, loading, roleLoading } = useAuth();
  const greetingName =
    fullName ||
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split("@")[0] ||
    "";

  if (loading || (user && roleLoading)) {
    return (
      <div className="p-6 md:p-10 max-w-[1600px] mx-auto space-y-6">
        <Skeleton className="h-12 w-72" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-[320px]" />
      </div>
    );
  }

  if (role === "atleta") return <AthleteDashboard greetingName={greetingName} />;
  if (role === "nutrizionista") return <NutritionistDashboard greetingName={greetingName} />;
  return <CoachDashboard greetingName={greetingName} />;
}

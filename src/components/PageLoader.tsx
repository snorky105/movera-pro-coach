import { Loader2 } from "lucide-react";

export default function PageLoader({ className = "min-h-screen" }: { className?: string }) {
  return (
    <div className={`${className} flex items-center justify-center bg-background`}>
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
    </div>
  );
}

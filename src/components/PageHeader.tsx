import { useEffect } from "react";

interface PageHeaderProps {
  title: string;
  description?: string;
  children?: React.ReactNode;
}

export function PageHeader({ title, description, children }: PageHeaderProps) {
  // Il nome della pagina anche nella scheda del browser e nella cronologia.
  useEffect(() => {
    const before = document.title;
    document.title = `${title} | Movera`;
    return () => {
      document.title = before;
    };
  }, [title]);

  return (
    <div className="mb-5 flex flex-col gap-3 md:mb-6 md:flex-row md:items-end md:justify-between md:gap-6">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold text-balance break-words md:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

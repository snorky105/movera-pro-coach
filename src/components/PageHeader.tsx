interface PageHeaderProps {
  /** Saluto sopra il titolo, solo nelle dashboard. */
  greeting?: string;
  title: string;
  description?: string;
  children?: React.ReactNode;
}

export function PageHeader({ greeting, title, description, children }: PageHeaderProps) {
  return (
    <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8">
      <div className="space-y-1.5">
        {greeting && <p className="text-muted-foreground">{greeting}</p>}
        <h1 className="font-display text-3xl md:text-4xl  font-bold tracking-tight text-foreground text-balance">
          {title}
        </h1>
        {description && (
          <p className="text-muted-foreground max-w-2xl text-balance">{description}</p>
        )}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

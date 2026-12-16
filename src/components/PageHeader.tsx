interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  children?: React.ReactNode;
}

export function PageHeader({ eyebrow, title, description, children }: PageHeaderProps) {
  return (
    <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8">
      <div className="space-y-1.5">
        {eyebrow && (
          <p className="text-xs uppercase tracking-[0.2em] text-accent font-medium">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-4xl md:text-[42px] font-semibold tracking-tight text-foreground text-balance">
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

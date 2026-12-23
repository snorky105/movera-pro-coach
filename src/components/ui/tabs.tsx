import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";

import { cn } from "@/lib/utils";

const Tabs = TabsPrimitive.Root;

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      "inline-flex h-10 items-center justify-center rounded-md bg-muted p-1 text-muted-foreground",
      className,
    )}
    {...props}
  />
));
TabsList.displayName = TabsPrimitive.List.displayName;

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      "inline-flex items-center justify-center whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium ring-offset-background transition-all data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
      className,
    )}
    {...props}
  />
));
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      className,
    )}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

/** Per molte schede: una riga sola, che sul telefono scorre di lato. */
const SCROLL_LIST = "-mx-4 mb-5 flex h-auto justify-start gap-1 overflow-x-auto rounded-none border-b border-border bg-transparent px-4 py-0 [scrollbar-width:none] sm:mx-0 sm:px-0";
const SCROLL_TRIGGER =
  "h-11 shrink-0 rounded-none border-b-[3px] border-transparent px-3 transition-colors focus-visible:ring-inset focus-visible:ring-offset-0 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:font-semibold data-[state=active]:shadow-none";

const ScrollTabsList = ({ className, ...props }: React.ComponentPropsWithoutRef<typeof TabsList>) => (
  <TabsList className={cn(SCROLL_LIST, className)} {...props} />
);
const ScrollTabsTrigger = ({ className, onFocus, ...props }: React.ComponentPropsWithoutRef<typeof TabsTrigger>) => (
  <TabsTrigger
    className={cn(SCROLL_TRIGGER, className)}
    onFocus={(e) => {
      onFocus?.(e);
      e.currentTarget.scrollIntoView?.({ block: "nearest", inline: "center" });
    }}
    {...props}
  />
);

export { ScrollTabsList, ScrollTabsTrigger, Tabs, TabsList, TabsTrigger, TabsContent };

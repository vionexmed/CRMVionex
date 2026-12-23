import * as React from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check } from "@/components/icones";

import { cn } from "@/lib/utils";

const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(({ className, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn(
      "peer h-4 w-4 shrink-0 rounded-[2px] border border-traco-forte bg-card ring-offset-background transition-colors hover:border-foreground data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-invertido data-[state=indeterminate]:border-primary data-[state=indeterminate]:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:data-[state=checked]:border-border disabled:data-[state=checked]:bg-secondary disabled:data-[state=checked]:text-desabilitado disabled:border-border disabled:bg-secondary disabled:text-desabilitado",
      className,
    )}
    {...props}
  >
    {/* Desmarcada não monta o indicador: ele lê o estilo calculado ao entrar, e uma lista tem cinquenta. */}
    {props.checked !== false && <CheckboxPrimitive.Indicator className={cn("group flex h-full w-full items-center justify-center text-current")}>
      <Check className="h-3 w-3 group-data-[state=indeterminate]:hidden" />
      <span aria-hidden="true" className="hidden h-2 w-2 rounded-[1px] bg-current group-data-[state=indeterminate]:block" />
    </CheckboxPrimitive.Indicator>}
  </CheckboxPrimitive.Root>
));
Checkbox.displayName = CheckboxPrimitive.Root.displayName;

export { Checkbox };

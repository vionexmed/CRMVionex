import * as React from "react";
import * as SwitchPrimitives from "@radix-ui/react-switch";

import { cn } from "@/lib/utils";

const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitives.Root
    className={cn(
      "peer inline-flex group h-5 w-10 shrink-0 cursor-pointer items-center rounded-full border transition-colors data-[state=checked]:border-transparent data-[state=checked]:bg-primary disabled:data-[state=checked]:bg-secondary data-[state=unchecked]:border-traco-forte data-[state=unchecked]:bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:border-border disabled:bg-secondary disabled:text-desabilitado",
      className,
    )}
    {...props}
    ref={ref}
  >
    <SwitchPrimitives.Thumb
      className={cn(
        "pointer-events-none block h-3.5 w-3.5 rounded-full ring-0 transition-transform duration-200 data-[state=checked]:translate-x-[22px] data-[state=checked]:bg-primary-invertido data-[state=unchecked]:translate-x-0.5 data-[state=unchecked]:bg-traco-forte group-disabled:bg-desabilitado",
      )}
    />
  </SwitchPrimitives.Root>
));
Switch.displayName = SwitchPrimitives.Root.displayName;

export { Switch };

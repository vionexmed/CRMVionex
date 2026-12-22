import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "vx-control inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-sm font-semibold ring-offset-background transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:pointer-events-none disabled:border-transparent disabled:bg-secondary disabled:text-desabilitado disabled:shadow-none [&>svg]:mx-0 [&_svg]:pointer-events-none [&_svg]:size-5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "vx-btn-primary text-primary-foreground",
        destructive: "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90 active:bg-destructive/80",
        /* "Secondary" do Fluent: superfície neutra com traço; a marca não entra. */
        outline: "border border-input bg-card text-foreground shadow-sm hover:bg-surface-2 active:bg-pressionado",
        secondary: "bg-secondary text-secondary-foreground hover:bg-pressionado",
        /* "Subtle": só o fundo responde. */
        ghost: "text-neutral hover:text-foreground disabled:bg-transparent hover:bg-secondary active:bg-pressionado",
        link: "text-primary disabled:bg-transparent underline-offset-4 hover:underline",
      },
      size: {
        /* 32px: o controle médio do Fluent (`--control-h`). */
        default: "h-control min-w-[5rem] px-3.5 py-1",
        sm: "h-8 rounded-md px-2.5 [&_svg]:size-4",
        lg: "h-10 rounded-md px-5",
        icon: "vx-control-icon h-control w-[var(--control-h)]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };

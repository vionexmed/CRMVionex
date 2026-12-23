import * as SheetPrimitive from "@radix-ui/react-dialog";
import { cva, type VariantProps } from "class-variance-authority";
import { X } from "@/components/icones";
import * as React from "react";

import { foraDaLigacao } from "@/lib/fora-da-ligacao";
import { cn } from "@/lib/utils";

const Sheet = SheetPrimitive.Root;

const SheetTrigger = SheetPrimitive.Trigger;

const SheetClose = SheetPrimitive.Close;

const SheetPortal = SheetPrimitive.Portal;

const SheetOverlay = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Overlay
    className={cn(
      "vx-overlay fixed inset-0 z-50 bg-vela data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className,
    )}
    {...props}
    ref={ref}
  />
));
SheetOverlay.displayName = SheetPrimitive.Overlay.displayName;

const sheetVariants = cva(
  "vx-sheet fixed z-50 flex max-h-dvh flex-col gap-4 overflow-hidden bg-card p-4 shadow-janela data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:duration-180 data-[state=open]:duration-250 sm:p-6",
  {
    variants: {
      side: {
        top: "inset-x-0 top-0 rounded-b-lg border-b data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top",
        bottom:
          "inset-x-0 bottom-0 rounded-t-lg border-t data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom",
        left: "inset-y-0 left-0 h-dvh w-full border-r border-transparent dark:border-border data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left sm:max-w-sm",
        right:
          "inset-y-0 right-0 h-dvh w-full border-l border-transparent dark:border-border data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:max-w-sm",
      },
    },
    defaultVariants: {
      side: "right",
    },
  },
);

const Miolo = ({ children }: { children: React.ReactNode }) => (
  <>
    <div data-overlay-scroll className="-m-1 flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto p-1 [gap:inherit]">{children}</div>
    <SheetPrimitive.Close className="vx-overlay-close absolute right-2 top-2 z-20 flex h-11 w-11 items-center justify-center rounded-md bg-card text-muted-foreground ring-offset-background transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none">
      <X className="h-4 w-4" />
      <span className="sr-only">Fechar</span>
    </SheetPrimitive.Close>
  </>
);

interface SheetContentProps
  extends React.ComponentPropsWithoutRef<typeof SheetPrimitive.Content>,
    VariantProps<typeof sheetVariants> {}

const SheetContent = React.forwardRef<React.ElementRef<typeof SheetPrimitive.Content>, SheetContentProps>(
  ({ side = "right", className, children, ...props }, ref) => (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Content ref={ref} className={cn(sheetVariants({ side }), className)} {...props} onInteractOutside={foraDaLigacao(props.onInteractOutside)}>
        <Miolo>{children}</Miolo>
      </SheetPrimitive.Content>
    </SheetPortal>
  ),
);
SheetContent.displayName = SheetPrimitive.Content.displayName;

/**
 * A gaveta encaixada ao lado da página, sem véu e sem prender o foco: o que está do lado continua
 * em uso, e clicar nele não a fecha. Vai dentro de um `Sheet` com `modal={false}`.
 */
const SheetAoLado = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Content>,
  Omit<React.ComponentPropsWithoutRef<typeof SheetPrimitive.Content>, "onInteractOutside"> & { container: HTMLElement }
>(({ className, children, container, ...props }, ref) => (
  <SheetPortal container={container}>
    <SheetPrimitive.Content ref={ref} role="complementary" onInteractOutside={(e) => e.preventDefault()}
      className={cn("vx-ficha-ao-lado relative flex shrink-0 flex-col gap-4 overflow-hidden bg-card p-6 outline-none", className)} {...props}>
      <Miolo>{children}</Miolo>
    </SheetPrimitive.Content>
  </SheetPortal>
));
SheetAoLado.displayName = "SheetAoLado";

const SheetHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("sticky -top-1 z-10 flex shrink-0 flex-col gap-1 bg-card pb-2 pr-10 text-left", className)} {...props} />
);
SheetHeader.displayName = "SheetHeader";

const SheetFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("sticky -bottom-1 z-10 -mb-1 flex shrink-0 flex-col-reverse gap-2 bg-card pb-1 pt-4 sm:flex-row sm:justify-end", className)} {...props} />
);
SheetFooter.displayName = "SheetFooter";

const SheetTitle = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Title>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Title ref={ref} className={cn("text-xl font-semibold text-foreground", className)} {...props} />
));
SheetTitle.displayName = SheetPrimitive.Title.displayName;

const SheetDescription = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Description>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Description ref={ref} className={cn("text-sm text-muted-foreground", className)} {...props} />
));
SheetDescription.displayName = SheetPrimitive.Description.displayName;

export {
  Sheet,
  SheetAoLado,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetOverlay,
  SheetPortal,
  SheetTitle,
  SheetTrigger,
};

import * as React from "react";
import { PanelLeft } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

/**
 * O estado e a moldura da navegação lateral.
 *
 * No desktop é uma coluna comum da casca (sem `position: fixed`): a casca tem altura
 * fixa, então quem rola é só o conteúdo. No celular vira gaveta.
 */
type SidebarContext = {
  state: "expanded" | "collapsed";
  open: boolean;
  setOpen: (open: boolean) => void;
  openMobile: boolean;
  setOpenMobile: (open: boolean) => void;
  isMobile: boolean;
  toggleSidebar: () => void;
};

const SidebarContext = React.createContext<SidebarContext | null>(null);

function useSidebar() {
  const context = React.useContext(SidebarContext);
  if (!context) throw new Error("useSidebar precisa estar dentro de um SidebarProvider.");
  return context;
}

/** Em campo de texto, Ctrl/⌘ B é negrito: não pode recolher a lateral no meio da escrita. */
const estaEscrevendo = (alvo: EventTarget | null) => alvo instanceof HTMLElement
  && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName));

const SidebarProvider = React.forwardRef<
  HTMLDivElement,
  React.ComponentProps<"div"> & {
    defaultOpen?: boolean;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
  }
>(({ defaultOpen = true, open: openProp, onOpenChange, className, children, ...props }, ref) => {
  const isMobile = useIsMobile();
  const [openMobile, setOpenMobile] = React.useState(false);
  const [interno, setInterno] = React.useState(defaultOpen);
  const open = openProp ?? interno;
  const setOpen = React.useCallback((valor: boolean) => {
    if (onOpenChange) onOpenChange(valor); else setInterno(valor);
  }, [onOpenChange]);
  const toggleSidebar = React.useCallback(() => {
    if (isMobile) setOpenMobile((aberta) => !aberta); else setOpen(!open);
  }, [isMobile, open, setOpen]);

  React.useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "b" || !(e.metaKey || e.ctrlKey) || estaEscrevendo(e.target)) return;
      e.preventDefault();
      toggleSidebar();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [toggleSidebar]);

  const state = open ? "expanded" : "collapsed";
  const valor = React.useMemo<SidebarContext>(
    () => ({ state, open, setOpen, isMobile, openMobile, setOpenMobile, toggleSidebar }),
    [state, open, setOpen, isMobile, openMobile, toggleSidebar],
  );

  return (
    <SidebarContext.Provider value={valor}>
      <TooltipProvider delayDuration={300}>
        <div ref={ref} className={cn("flex h-dvh w-full flex-col overflow-hidden bg-sidebar", className)} {...props}>
          {children}
        </div>
      </TooltipProvider>
    </SidebarContext.Provider>
  );
});
SidebarProvider.displayName = "SidebarProvider";

const Sidebar = React.forwardRef<HTMLDivElement, React.ComponentProps<"div">>(({ className, children, ...props }, ref) => {
  const { isMobile, state, openMobile, setOpenMobile } = useSidebar();

  if (isMobile) {
    return (
      <Sheet open={openMobile} onOpenChange={setOpenMobile}>
        <SheetContent side="left" data-sidebar="sidebar" data-mobile="true" className="w-72 bg-sidebar p-0 text-sidebar-foreground sm:p-0">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">Páginas do Vionex CRM</SheetDescription>
          <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <div
      ref={ref}
      data-sidebar="sidebar"
      data-state={state}
      className={cn(
        "hidden h-full shrink-0 flex-col overflow-hidden bg-sidebar text-sidebar-foreground transition-[width] duration-200 md:flex",
        state === "collapsed" ? "w-14" : "w-60",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
});
Sidebar.displayName = "Sidebar";

const SidebarTrigger = React.forwardRef<React.ElementRef<typeof Button>, React.ComponentProps<typeof Button>>(
  ({ className, onClick, ...props }, ref) => {
    const { toggleSidebar } = useSidebar();
    return (
      <Button ref={ref} data-sidebar="trigger" type="button" variant="ghost" size="icon" className={className}
        onClick={(e) => { onClick?.(e); toggleSidebar(); }} {...props}>
        <PanelLeft aria-hidden="true" />
      </Button>
    );
  },
);
SidebarTrigger.displayName = "SidebarTrigger";

const SidebarHeader = React.forwardRef<HTMLDivElement, React.ComponentProps<"div">>(({ className, ...props }, ref) =>
  <div ref={ref} data-sidebar="header" className={cn("flex shrink-0 flex-col p-2", className)} {...props} />);
SidebarHeader.displayName = "SidebarHeader";

const SidebarContent = React.forwardRef<HTMLDivElement, React.ComponentProps<"div">>(({ className, ...props }, ref) =>
  <div ref={ref} data-sidebar="content" className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden p-2", className)} {...props} />);
SidebarContent.displayName = "SidebarContent";

const SidebarFooter = React.forwardRef<HTMLDivElement, React.ComponentProps<"div">>(({ className, ...props }, ref) =>
  <div ref={ref} data-sidebar="footer" className={cn("flex shrink-0 flex-col p-2", className)} {...props} />);
SidebarFooter.displayName = "SidebarFooter";

export { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarProvider, SidebarTrigger, useSidebar };

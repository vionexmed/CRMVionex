import { CheckCircle2, XCircle } from "@/components/icones";
import { useToast } from "@/hooks/use-toast";
import { Toast, ToastClose, ToastDescription, ToastProvider, ToastTitle, ToastViewport } from "@/components/ui/toast";

/**
 * O aviso: uma pílula no alto, com o que aconteceu numa linha e "Desfazer" ao lado. Some sozinha,
 * ou arrastando para cima. A falha traz o motivo embaixo e um botão de fechar, porque se lê com calma.
 */
export function Toaster() {
  const { toasts } = useToast();

  return (
    <ToastProvider swipeDirection="up" swipeThreshold={24}>
      {toasts.map(function ({ id, title, description, action, ...props }) {
        const falha = props.variant === "destructive";
        const Icone = falha ? XCircle : CheckCircle2;
        return (
          <Toast key={id} {...props}>
            <Icone filled aria-hidden="true" className={falha ? "vx-aviso-falha h-5 w-5 shrink-0" : "vx-aviso-certo h-5 w-5 shrink-0"} />
            <div className={falha ? "min-w-0 flex-1 py-1" : "flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 py-1"}>
              {title && <ToastTitle className="min-w-0 break-words">{title}</ToastTitle>}
              {description && <ToastDescription className="min-w-0 break-words">{description}</ToastDescription>}
            </div>
            {action && <div className="ml-1 shrink-0">{action}</div>}
            {falha && <ToastClose />}
          </Toast>
        );
      })}
      <ToastViewport />
    </ToastProvider>
  );
}

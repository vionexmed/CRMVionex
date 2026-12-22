import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("vx-shimmer rounded-md", className)} {...props} />;
}

export { Skeleton };

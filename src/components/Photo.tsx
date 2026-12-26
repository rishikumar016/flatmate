import Image from "next/image";
import { cn } from "cn";

/** Drawings and photos chosen by the user. Shows a plain tile when there is no photo. */
export function Photo({ src, alt, className }: { src?: string; alt: string; className?: string }) {
  if (!src) return <div className={cn("no-photo", className)}>No photo yet</div>;
  return <Image unoptimized src={src} alt={alt} width={800} height={600} className={className} />;
}

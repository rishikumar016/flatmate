import Image from "next/image";
import { cn } from "cn";

/** Drawings and photos chosen by the user. Shows a plain tile when there is no photo. `first` is for photos seen without scrolling. */
export function Photo({ src, alt, first, className }: { src?: string; alt: string; first?: boolean; className?: string }) {
  if (!src) return <div className={cn("no-photo", className)}>No photo yet</div>;
  return <Image unoptimized src={src} alt={alt} width={800} height={600} loading={first ? "eager" : "lazy"} className={className} />;
}

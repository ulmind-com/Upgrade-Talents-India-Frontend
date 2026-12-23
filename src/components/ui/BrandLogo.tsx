"use client";

import { cn } from "@/lib/utils";

type Props = {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
};

/**
 * Festive Upgrade Talents India logo wrapper (renders the generated
 * red satin Christmas bow logo PNGs cleanly across header, drawer & footer).
 */
export default function BrandLogo({
  src,
  alt,
  className,
  imgClassName,
}: Props) {
  return (
    <span className={cn("relative inline-flex shrink-0 items-center", className)}>
      <img
        src={src}
        alt={alt}
        className={cn("block w-auto object-contain", imgClassName)}
      />
    </span>
  );
}

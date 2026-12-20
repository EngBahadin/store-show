
import Image from "next/image";

import { isLifestylePhoto, isOfficialProductPhoto, productImage, type Product, type ProductColor } from "@/data/products";

export function ProductThumbnail({
  product,
  color,
  alt = product.name,
}: {
  product: Product;
  color?: ProductColor;
  alt?: string;
}) {
  const photo = productImage(product, color);
  return (
    <span className="relative block aspect-square w-20 shrink-0 overflow-hidden bg-secondary dark:bg-card sm:w-24">
      <Image
        src={photo}
        alt={alt}
        fill
        sizes="(min-width: 640px) 96px, 80px"
        className={isLifestylePhoto(product) || isOfficialProductPhoto(photo) ? "object-cover" : "object-contain p-2 mix-blend-multiply dark:mix-blend-normal"}
      />
    </span>
  );
}

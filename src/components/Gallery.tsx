"use client";

import { useState } from "react";
import { ImagePlaceholder } from "@/components/ImagePlaceholder";

export function Gallery({
  images,
  title,
  initials,
}: {
  images: { id: string; url: string }[];
  title: string;
  initials: string;
}) {
  const [active, setActive] = useState(0);
  if (images.length === 0) return <ImagePlaceholder initials={initials} title={title} />;
  const current = images[Math.min(active, images.length - 1)];

  return (
    <div>
      <div className="overflow-hidden rounded-lg border border-line bg-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={current.url} alt={title} className="aspect-square w-full object-cover" />
      </div>
      {images.length > 1 ? (
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setActive(index)}
              aria-label={`Photo ${index + 1}`}
              className={`overflow-hidden rounded-md border ${index === active ? "border-rose" : "border-line"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.url} alt="" className="h-16 w-16 object-cover" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

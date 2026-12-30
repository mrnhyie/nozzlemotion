"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { HeroVideo } from "@/components/hero-video";

const BACKGROUND_IMAGES = [
  { src: "/images/g-printing.jpg", alt: "FDM 3D printer laying a fresh object" },
  { src: "/images/g-parts.jpg", alt: "Orange 3D printed motor parts" },
  { src: "/images/e-astro-pi-case.jpg", alt: "Raspberry Pi in a 3D printed case" },
  { src: "/images/e-scaduino.jpg", alt: "3D printed Arduino-style circuit housing" },
  { src: "/images/g-prusa.jpg", alt: "Large frame part printing on a Prusa i3" },
  { src: "/images/p-klien-bottle.jpg", alt: "Green 3D printed Klein bottle" },
];

export function HeroBackground() {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % BACKGROUND_IMAGES.length);
    }, 4500);

    return () => clearInterval(timer);
  }, []);

  return (
    <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-neutral-950" aria-hidden="true">
      {/* Base looping 3D printing video */}
      <HeroVideo src="/video/hero-printing.mp4" poster="/video/hero-poster.jpg" />

      {/* Subtle crossfading 3D print photography layer */}
      {BACKGROUND_IMAGES.map((img, idx) => (
        <Image
          key={img.src}
          src={img.src}
          alt={img.alt}
          fill
          priority={idx === 0}
          sizes="100vw"
          className={`object-cover transition-opacity duration-1000 ease-in-out ${
            idx === activeIndex ? "opacity-35" : "opacity-0"
          }`}
        />
      ))}

      {/* Dark scrim for crisp text & CTA contrast */}
      <div className="absolute inset-0 bg-gradient-to-b from-neutral-950/75 via-neutral-950/55 to-neutral-950/85" />
    </div>
  );
}

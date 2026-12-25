import Image from "next/image";
import Link from "next/link";

import { ThemedDecorativeImage } from "@/components/ThemedDecorativeImage";

interface PlateProps {
  src: string;
  /** Shown instead of `src` in the dark theme. */
  darkSrc?: string | null;
  /** What the picture shows. Pass `darkCaption` when the dark one differs. */
  caption?: string | null;
  darkCaption?: string | null;
  /**
   * The picture's own size in pixels, for one that belongs to a text: it is
   * shown whole, in its own shape, and fetched when it comes near. Without it
   * the frame is three by two and the picture fills it.
   */
  size?: { width: number; height: number };
  /** With `size`: how wide it is drawn, as in the `sizes` of an image. A small picture without it fetches a file four times too heavy. */
  sizes?: string;
  /** With `size`: fetch it at once, for the picture a page opens with. */
  priority?: boolean;
  /** "image" for art made to look photographic. */
  kind?: "illustration" | "image";
}

/** Captions come with and without their full stop; the disclosure follows one. */
const sentence = (text: string) => `${text.trim().replace(/\.$/, "")}. `;

/**
 * The one way art appears: framed, captioned, and never behind words. Every
 * plate says what the picture is and links to the imagery policy, whether or
 * not it has a caption.
 */
export function Plate({ src, darkSrc = null, caption, darkCaption, size, sizes = "(max-width: 767px) 100vw, 44rem", priority = false, kind = "illustration" }: PlateProps) {
  return (
    <figure className="plate" data-tall={size && size.height > size.width ? "" : undefined}>
      <span className="plate__frame">
        {size ? (
          <Image src={src} alt="" aria-hidden="true" {...size} priority={priority} sizes={sizes} />
        ) : (
          <ThemedDecorativeImage className="plate__picture" src={src} darkSrc={darkSrc} />
        )}
      </span>
      <figcaption className="plate__caption">
        {caption && darkSrc && darkCaption ? (
          <>
            <span className="theme-light-only">{sentence(caption)}</span>
            <span className="theme-dark-only">{sentence(darkCaption)}</span>
          </>
        ) : caption ? (
          sentence(caption)
        ) : null}
        Editorial {kind},{" "}
        <Link href="/licensing#imagery">AI-assisted, non-documentary</Link>.
      </figcaption>
    </figure>
  );
}

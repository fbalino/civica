import Link from "next/link";

import { ThemedDecorativeImage } from "@/components/ThemedDecorativeImage";

interface PlateProps {
  src: string;
  /** Shown instead of `src` in the dark theme. */
  darkSrc?: string | null;
  /** What the picture shows. Pass `darkCaption` when the dark one differs. */
  caption?: string | null;
  darkCaption?: string | null;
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
export function Plate({ src, darkSrc = null, caption, darkCaption, kind = "illustration" }: PlateProps) {
  return (
    <figure className="plate">
      <span className="plate__frame">
        <ThemedDecorativeImage className="plate__picture" src={src} darkSrc={darkSrc} />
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

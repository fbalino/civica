"use client";

import { useCallback, useState } from "react";
import { wikimediaUrl } from "@/lib/data/wikimedia-url";
import { Tooltip } from "@/components/editorial/Tooltip";

/*
 * A leader's official portrait, from Wikimedia Commons by its stored file name.
 *
 * Without a file, or when the file does not load, the initials stand in the same
 * square-cornered 4:5 frame. The picture is held at the top, where the face is.
 * The tooltip gives the name, the office, and the photo credit the license asks for.
 *
 * It is a client component only for the image that fails to load.
 */

function initialsOf(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.charAt(0).toUpperCase();
  return (parts[0]!.charAt(0) + parts[parts.length - 1]!.charAt(0)).toUpperCase();
}

export function LeaderPortrait({
  photoFile,
  personName,
  office,
  credit,
}: {
  photoFile: string | null;
  personName: string;
  /** The office this person holds — shown under their name in the tooltip. */
  office?: string | null;
  /** Full photo credit line; folded into the tooltip when a photo shows. */
  credit?: string | null;
}) {
  const [failed, setFailed] = useState(false);
  const showPhoto = Boolean(photoFile) && !failed;
  // A picture can fail before the page answers to scripts, and that is told nobody twice.
  const seen = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete && image.naturalWidth === 0) setFailed(true);
  }, []);

  const frame = showPhoto ? (
    <span className="lead-avatar">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={seen}
        className="lead-avatar-photo"
        src={wikimediaUrl(photoFile!, 240)}
        alt=""
        aria-hidden="true"
        width={96}
        height={120}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    </span>
  ) : (
    <span className="lead-avatar">
      <span className="lead-avatar-monogram" aria-hidden>
        {initialsOf(personName)}
      </span>
    </span>
  );

  const tip = (
    <span className="lead-portrait-tip">
      <span className="lead-portrait-tip-name">{personName}</span>
      {office && <span>{office}</span>}
      {showPhoto && credit && (
        <span className="lead-portrait-tip-credit">{credit}</span>
      )}
    </span>
  );

  return (
    <Tooltip
      content={tip}
      triggerRole="img"
      ariaLabel={`Portrait of ${personName}${office ? `, ${office}` : ""}`}
    >
      {frame}
    </Tooltip>
  );
}

"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/editorial/Button";

interface ShareButtonsProps {
  url: string;
  title: string;
}

const subscribeToShareAvailability = () => () => {};
const getShareAvailability = () => typeof navigator.share === "function";
const getServerShareAvailability = () => false;

/** Ways to pass an article on. The device's own menu appears where there is one. */
export function ShareButtons({ url, title }: ShareButtonsProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canNativeShare = useSyncExternalStore(subscribeToShareAvailability, getShareAvailability, getServerShareAvailability);

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        copyTimerRef.current = null;
        setCopied(false);
      }, 2000);
    } catch {
      // Without permission to write, the address bar still has the link.
    }
  };

  const at = (base: string, params: Record<string, string>) => `${base}?${new URLSearchParams(params)}`;
  const outside = { target: "_blank", rel: "noopener noreferrer", variant: "secondary", size: "sm" } as const;
  return (
    <div className="record-share">
      <Button variant="secondary" size="sm" onClick={copy}>
        <span role="status">{copied ? "Copied" : "Copy link"}</span>
      </Button>
      <Button {...outside} href={at("https://twitter.com/intent/tweet", { url, text: title })}>X</Button>
      <Button {...outside} href={at("https://www.linkedin.com/sharing/share-offsite/", { url })}>LinkedIn</Button>
      {canNativeShare ? (
        <Button variant="secondary" size="sm" onClick={() => void navigator.share({ title, url }).catch(() => {})}>
          More
        </Button>
      ) : null}
    </div>
  );
}

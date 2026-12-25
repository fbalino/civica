import { IntentLink } from "@/components/IntentLink";
import type { ComponentProps, ReactNode } from "react";

interface ButtonLook {
  children: ReactNode;
  /**
   * `primary`: the one thing to do here. `secondary`: any other action.
   * `quiet`: an action in a dense tool. `danger`: removes or rejects.
   * `text`: looks like a link, for the way on from a section.
   */
  variant?: "primary" | "secondary" | "quiet" | "danger" | "text";
  size?: "md" | "sm";
  /** An arrow after the words: this leads to another page. */
  arrow?: boolean;
}

type ButtonProps = ButtonLook & { href?: undefined; /** Working: keeps its place and the focus, and takes no more presses. */ busy?: boolean } & ComponentProps<"button">;
type LinkProps = ButtonLook & { href: string } & Omit<ComponentProps<"a">, "href">;

/** Files and other sites: not pages of this app, so nothing to prefetch. */
const isPage = (href: string) => /^[/?#](?!\/|api\/)/.test(href);

/** Something to press, or a link that looks like it. Other props go to the element. */
export function Button({ children, variant = "primary", size = "md", arrow = false, className, ...props }: ButtonProps | LinkProps) {
  const classes = ["btn", `btn--${variant}`, size === "sm" && "btn--sm", className].filter(Boolean).join(" ");
  const after = arrow ? <span aria-hidden="true">→</span> : null;

  if (props.href !== undefined) {
    const { href, download, ...rest } = props;
    return isPage(href) && download === undefined ? (
      <IntentLink className={classes} href={href} {...rest}>
        {children}
        {after}
      </IntentLink>
    ) : (
      <a className={classes} href={href} download={download} {...rest}>
        {children}
        {after}
      </a>
    );
  }

  const { busy = false, type = "button", onClick, ...rest } = props;
  return (
    <button
      className={classes}
      type={busy ? "button" : type}
      onClick={busy ? undefined : onClick}
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      {...rest}
    >
      {children}
      {busy ? <span className="btn__spinner" aria-hidden="true" /> : after}
    </button>
  );
}

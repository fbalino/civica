import type { CSSProperties } from "react";

type StatusDotState = "active" | "idle" | "warn" | "down";

interface StatusDotProps {
  state?: StatusDotState;
  size?: number;
  label?: string;
}

const STATE_COLOR: Record<StatusDotState, string> = {
  active: "var(--status-success)",
  idle:   "var(--mark-soft)",
  warn:   "var(--status-warning)",
  down:   "var(--status-danger)",
};

export function StatusDot({ state = "active", size = 8, label }: StatusDotProps) {
  const style: CSSProperties = {
    display: "inline-block",
    width: size,
    height: size,
    borderRadius: "var(--radius-mark)",
    background: STATE_COLOR[state],
    flexShrink: 0,
  };
  return <span style={style} role="img" aria-label={label ?? state} />;
}

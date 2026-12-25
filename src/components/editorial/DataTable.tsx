import type { HTMLAttributes, ReactNode } from "react";
import { TableScroll } from "@/components/editorial/TableScroll";

export function DataTable({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLTableElement> & { children: ReactNode }) {
  // The canonical `editorial-data-table` styling (cell padding, hairline
  // borders, header typography) is ALWAYS applied; a caller-supplied
  // className is additive, never a replacement — otherwise a page-level
  // class silently strips the whole table system (bit the admin tables).
  return (
    <TableScroll wrap>
      <table
        className={
          className
            ? `editorial-data-table ${className}`
            : "editorial-data-table"
        }
        {...props}
      >
        {children}
      </table>
    </TableScroll>
  );
}

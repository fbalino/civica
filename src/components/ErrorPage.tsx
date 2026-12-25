import type { ReactNode } from "react";

import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/editorial/Button";

/**
 * What a reader sees when a page fails on our side. It says that the page
 * exists, offers another try, and gives the reference that finds the failure
 * in the logs.
 */
export function ErrorPage({ title, children, digest, onRetry }: { title: string; children: ReactNode; digest?: string; onRetry: () => void }) {
  return (
    <PageHeader
      titleId="error-title"
      title={title}
      description={
        <>
          {children}
          {digest ? <> Reference: <code>{digest}</code></> : null}
        </>
      }
    >
      <Button onClick={onRetry}>Try again</Button>
      <Button href="/" variant="secondary">Go to the home page</Button>
    </PageHeader>
  );
}

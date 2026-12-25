"use client";

import { useState } from "react";

import { Pagination, ShowMore } from "@/components/editorial/Pagination";

export function PaginationDemo() {
  const [page, setPage] = useState(1);
  return <Pagination page={page} pageCount={3} label="Example pages" onPage={setPage} />;
}

export function ShowMoreDemo() {
  const [shown, setShown] = useState(20);
  return (
    <>
      <ShowMore shown={shown} total={52} noun="parties" onMore={() => setShown((rows) => rows + 20)} />
      {shown >= 52 ? <p>All 52 parties are on show.</p> : null}
    </>
  );
}

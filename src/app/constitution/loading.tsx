import { PageLoading, Skeleton } from "@/components/PageLoading";

export default function Loading() {
  return (
    <PageLoading>
      <Skeleton shape="label" />
      <Skeleton shape="title" />
      <div className="page-loading__controls">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} shape="control" />
        ))}
      </div>
      <div className="constitution-explorer">
        <div className="constitution-explorer-middle">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} shape="row" />
          ))}
        </div>
        <div className="constitution-explorer-right">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} shape="card" />
          ))}
        </div>
      </div>
    </PageLoading>
  );
}

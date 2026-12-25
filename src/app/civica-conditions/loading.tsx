import { PageLoading, Skeleton } from "@/components/PageLoading";

export default function Loading() {
  return (
    <PageLoading>
      <Skeleton shape="label" />
      <Skeleton shape="title" />
      <Skeleton shape="line" />
      <Skeleton shape="line" />
      <div className="page-loading__controls">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} shape="control" />
        ))}
      </div>
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} shape="row" />
      ))}
    </PageLoading>
  );
}

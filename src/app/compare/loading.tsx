import { PageLoading, Skeleton } from "@/components/PageLoading";

export default function Loading() {
  return (
    <PageLoading hero>
      <div className="picker-row compare-selector-grid">
        <Skeleton shape="card" />
        <Skeleton shape="card" />
        <Skeleton shape="card" />
      </div>
    </PageLoading>
  );
}

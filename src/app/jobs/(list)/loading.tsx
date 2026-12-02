import { Container } from "@/components/layout/Container";
import { LoadingRegion, Skeleton } from "@/components/ui/Skeleton";

/** 공고 목록을 불러오는 동안: 제목 + 카드 4개 모양 */
export default function Loading() {
  return (
    <Container className="flex flex-col gap-6 py-8 sm:py-12">
      <LoadingRegion label="공고 목록을 불러오는 중">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-4 w-56" />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }, (_, i) => (
              <div
                key={i}
                className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5 sm:p-6"
              >
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-1/3" />
                </div>
                <div className="flex justify-between">
                  <Skeleton className="h-5 w-14" />
                  <Skeleton className="h-4 w-24" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </LoadingRegion>
    </Container>
  );
}

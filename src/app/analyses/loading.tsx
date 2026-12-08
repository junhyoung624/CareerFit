import { Container } from "@/components/layout/Container";
import { LoadingRegion, Skeleton } from "@/components/ui/Skeleton";

/** 매칭 탭을 불러오는 동안: 제목 + 공고 목록 + 매칭 기록 모양 */
export default function Loading() {
  return (
    <Container className="flex flex-col gap-8 py-8 sm:py-12">
      <LoadingRegion label="매칭 화면을 불러오는 중">
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-4 w-full max-w-md" />
          </div>
          <div className="flex flex-col gap-4">
            <Skeleton className="h-5 w-36" />
            <div className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex justify-between gap-3 p-4 sm:px-5">
                  <div className="flex flex-col gap-2">
                    <Skeleton className="h-5 w-48" />
                    <Skeleton className="h-4 w-28" />
                  </div>
                  <Skeleton className="h-9 w-24" />
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-4">
            <Skeleton className="h-5 w-24" />
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        </div>
      </LoadingRegion>
    </Container>
  );
}

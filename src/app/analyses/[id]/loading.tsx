import { Container } from "@/components/layout/Container";
import {
  LoadingRegion,
  Skeleton,
  SkeletonText,
} from "@/components/ui/Skeleton";

/** 매칭 결과를 불러오는 동안: 제목 + 요약 줄 + 요구사항 카드 모양 */
export default function Loading() {
  return (
    <Container className="flex flex-col gap-6 py-8 sm:py-12">
      <LoadingRegion label="매칭 결과를 불러오는 중">
        <div className="flex flex-col gap-6">
          <Skeleton className="h-4 w-24" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-3/4 max-w-md" />
            <Skeleton className="h-4 w-48" />
          </div>
          <Skeleton className="h-4 w-64" />
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="flex flex-col gap-3 rounded-card border border-line bg-surface p-5 sm:p-6"
            >
              <Skeleton className="h-6 w-20" />
              <Skeleton className="h-5 w-1/2" />
              <SkeletonText lines={2} />
            </div>
          ))}
        </div>
      </LoadingRegion>
    </Container>
  );
}

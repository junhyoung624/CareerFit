import { Container } from "@/components/layout/Container";
import {
  LoadingRegion,
  Skeleton,
  SkeletonText,
} from "@/components/ui/Skeleton";

/** 공고 상세를 불러오는 동안: 제목·정보 줄 + 버튼 + 본문 카드 모양 */
export default function Loading() {
  return (
    <Container className="flex flex-col gap-6 py-8 sm:py-12">
      <LoadingRegion label="공고를 불러오는 중">
        <div className="flex flex-col gap-6">
          <Skeleton className="h-4 w-16" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-3/4 max-w-md" />
            <Skeleton className="h-4 w-56" />
          </div>
          <div className="flex gap-3">
            <Skeleton className="h-11 w-40" />
            <Skeleton className="h-11 w-28" />
          </div>
          <div className="flex flex-col gap-4 rounded-card border border-line bg-surface p-6 sm:p-8">
            <Skeleton className="h-5 w-24" />
            <SkeletonText lines={8} />
          </div>
        </div>
      </LoadingRegion>
    </Container>
  );
}

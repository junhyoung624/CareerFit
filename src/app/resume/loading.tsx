import { Container } from "@/components/layout/Container";
import {
  LoadingRegion,
  Skeleton,
  SkeletonText,
} from "@/components/ui/Skeleton";

/** 이력서 정보를 불러오는 동안: 제목 + 파일 카드 + 업로드 영역 모양 */
export default function Loading() {
  return (
    <Container size="narrow" className="py-8 sm:py-12">
      <div className="flex flex-col gap-6">
        <LoadingRegion label="이력서 정보를 불러오는 중">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-8 w-24" />
              <Skeleton className="h-4 w-72 max-w-full" />
            </div>
            <div className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5 sm:p-6">
              <Skeleton className="h-5 w-1/2" />
              <SkeletonText lines={4} />
            </div>
            <Skeleton className="h-40 w-full rounded-card" />
          </div>
        </LoadingRegion>
      </div>
    </Container>
  );
}

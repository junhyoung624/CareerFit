import { Container } from "@/components/layout/Container";
import {
  LoadingRegion,
  Skeleton,
  SkeletonText,
} from "@/components/ui/Skeleton";

/** 초안 목록을 불러오는 동안: 제목 + 초안 카드 2개 모양 */
export default function Loading() {
  return (
    <Container size="narrow" className="flex flex-col gap-6 py-8 sm:py-12">
      <LoadingRegion label="경험 초안을 불러오는 중">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <div className="flex flex-col gap-4">
            {Array.from({ length: 2 }, (_, i) => (
              <div
                key={i}
                className="flex flex-col gap-4 rounded-card border border-line bg-surface p-6"
              >
                <Skeleton className="h-5 w-48" />
                <SkeletonText lines={4} />
                <Skeleton className="h-9 w-32" />
              </div>
            ))}
          </div>
        </div>
      </LoadingRegion>
    </Container>
  );
}

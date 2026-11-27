import { Container } from "@/components/layout/Container";
import {
  LoadingRegion,
  Skeleton,
  SkeletonText,
} from "@/components/ui/Skeleton";

/** 서버에서 페이지를 준비하는 동안 보이는 화면 (로그인 확인, DB 조회 등) */
export default function Loading() {
  return (
    <Container className="py-8 sm:py-12">
      <LoadingRegion>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-8 w-40" />
          <SkeletonText />
        </div>
      </LoadingRegion>
    </Container>
  );
}

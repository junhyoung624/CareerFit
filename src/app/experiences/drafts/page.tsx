import { redirect } from "next/navigation";

/**
 * 예전 "경험 초안 검토" 화면 (W3-1b). 이력서를 올리면 경험이 바로 저장되도록 바뀌어서 (#14)
 * 더 이상 쓰지 않습니다. 북마크·옛 링크로 들어오면 내 경험 목록으로 보냅니다.
 */
export default function DraftsPage() {
  redirect("/experiences");
}

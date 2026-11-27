import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";

/**
 * 서버 컴포넌트 / Server Action / Route Handler용 Supabase 클라이언트.
 * 요청의 쿠키에서 로그인 세션을 읽으므로, 요청마다 새로 만들어야 합니다 (전역 변수로 공유 금지).
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // 서버 컴포넌트에서는 쿠키를 쓸 수 없어 에러가 납니다.
            // 세션 갱신은 W1-4의 proxy.ts가 담당하므로 여기서는 무시해도 됩니다.
          }
        },
      },
    },
  );
}

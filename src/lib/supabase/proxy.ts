import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";

/**
 * proxy.ts에서 매 요청마다 호출합니다.
 * 1) 만료가 가까운 로그인 토큰을 갱신하고, 새 쿠키를 응답에 실어 브라우저에 저장시킵니다.
 *    (서버 컴포넌트는 쿠키를 쓸 수 없어서 이 갱신을 proxy가 대신 맡습니다.)
 * 2) 로그인한 사용자의 id를 돌려줍니다. (없으면 null)
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          // 요청 쪽에도 반영해야 이어지는 서버 컴포넌트가 새 토큰을 읽습니다.
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          // 인증 쿠키가 담긴 응답이 CDN에 캐시되지 않도록 하는 헤더
          Object.entries(headers).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  // getClaims(): 토큰 서명을 검증하고 필요하면 갱신합니다.
  // 이 호출과 createServerClient 사이에 다른 코드를 넣지 마세요 (세션이 꼬일 수 있음).
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub ?? null;

  return { response, userId };
}

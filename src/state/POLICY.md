# src/state 정책

**상태:** 승인

## 범위

맡는 일:

- 여러 화면이 함께 보는 데이터를 갖고, 서버와 맞추고, 바꾸는 일
- 사용자, 채팅 목록, 채팅별 메시지와 답변, 초안. 대기열(12단계 예정)

맡지 않는 일:

| 일 | 맡는 곳 |
| -- | ------- |
| 화면 문구 | `src/components` |
| 한 화면의 한 번 읽기 | `src/components` |
| 요청의 모양 | `src/api` |
| 주소 | `src/lib`의 `router.tsx` |
| 저장소 접근 | `src/lib`의 `storage.ts` |

## 가리키는 다른 정책

- 규칙의 원본은 [DESIGN 9.11절](../../docs/DESIGN.md#911-srcstate), Provider의 순서는 [7.1절](../../docs/DESIGN.md#71-상태)이다.
- 요청은 [api 정책](../api/POLICY.md), 저장소와 주소는 [lib 정책](../lib/POLICY.md)이다.
- 의존 방향은 [DESIGN 9.2절](../../docs/DESIGN.md#92-의존-방향)이다.
- 테스트의 층과 작성 규칙은 [DESIGN 11장](../../docs/DESIGN.md#11-테스트)이다.
- 이 정책의 형식은 [DESIGN 9.1절](../../docs/DESIGN.md#91-정책-파일의-형식)이다.

## 규칙

#### STATE-1. 파일마다 Provider 하나와 그 값을 읽는 훅 하나를 내보낸다 (기본)

- **규칙:** 한 파일에 한 주제다.
- **이유:** 찾기 쉽게 한다.
- **예:** `src/state/user.tsx:28`의 Provider와 `src/state/user.tsx:83`의 훅. 채팅 목록은 `src/state/chat-list.tsx:60`과 `:225`, 메시지는 `src/state/chats.tsx:33`과 `:64`.
- **확인 방법:** 리뷰.

#### STATE-2. context 값은 렌더마다 새로 만들지 않는다 (반드시)

- **규칙:** 값이 바뀔 때만 새 객체를 만든다.
- **이유:** 값이 바뀔 때마다 그 아래가 모두 다시 그려진다.
- **예:** `src/state/user.tsx:79`, `src/state/chat-list.tsx:201`, `src/state/chats.tsx:37`.
- **확인 방법:** e2e의 렌더 횟수.

#### STATE-3. Provider 밖에서 읽으면 던진다 (반드시)

- **규칙:** 읽는 훅이 Provider가 없음을 알아채고 던진다.
- **이유:** 빈 값으로 조용히 도는 화면을 막는다.
- **예:** `src/state/user.tsx:85`, `src/state/chat-list.tsx:227`, `src/state/chats.tsx:66`.
- **확인 방법:** 리뷰.

#### STATE-4. 서버 요청은 state가 한다 (기본)

- **규칙:** 한 화면에서만 쓰는 한 번 읽기만 컴포넌트가 직접 부른다.
- **이유:** 같은 데이터를 두 곳이 따로 갖지 않게 한다.
- **예:** 사용자 만들기는 `src/state/user.tsx:48`, 채팅 목록의 읽기는 `src/state/chat-list.tsx:75`, 고르기 화면만 쓰는 목록 읽기는 `src/components/user/user-picker.tsx:48`.
- **확인 방법:** 리뷰.

#### STATE-5. state는 components를 가져오지 않는다 (반드시)

- **규칙:** 의존 방향은 components에서 state로만이다.
- **이유:** DESIGN 9.2절.
- **예:** `src/state/user.tsx`는 `api`, `lib`, `shared`, `react`만 가져온다.
- **확인 방법:** `check:imports`.

#### STATE-6. 오류는 종류로 나누고, 문구는 components가 정한다 (기본)

- **규칙:** state는 화면에 보일 글을 만들지 않는다.
- **이유:** 같은 오류를 화면마다 다르게 말할 수 있다.
- **예:** state는 `src/state/problem.ts:20`에서 오류를 종류로 나누고, 문구는 `src/components/user/user-picker.tsx:17`과 `src/components/chat/composer-notice.tsx:6`이 정한다.
- **확인 방법:** 리뷰.

#### STATE-7. state는 주소와 화면 배치를 모른다 (반드시)

- **규칙:** 이동이 필요하면 부른 컴포넌트가 넘긴 `leave`를 순서의 그 자리에서 부르고, `leave`는 불리는 순간의 주소를 보고 이동할지 정한다.
- **이유:** 삭제한 뒤 홈으로 가는 순서를 화면이 정한다(F-DELETE-1). 지우는 사이에 다른 채팅으로 옮긴 사용자를 홈으로 끌고 가지 않는다.
- **예:** `src/state/use-delete-chat.ts:18`은 받은 `leave`를 부를 뿐이고, 주소를 보고 이동하는 것은 `src/components/chat/use-chat-actions.ts:50`이다. 새 채팅으로 가는 것도 `src/components/home/home-screen.tsx:38`이 그 순간의 주소를 보고 정한다. 사용자도 `src/state/user.tsx:40`은 잊기만 하고, 이동은 `src/components/shell/user-menu.tsx:13`가 한다.
- **확인 방법:** `check:imports`(router 가져오기 금지), e2e(F-DELETE-1).

#### STATE-8. 열쇠마다 나뉘고 자주 바뀌는 데이터는 외부 저장소와 `useSyncExternalStore`로 둔다 (기본)

- **규칙:** 구독은 열쇠 하나씩 한다.
- **이유:** 조각 하나에 앱 전체가 다시 그려지지 않게 한다.
- **예:** `src/state/chats.tsx:71`의 `useThread`. 저장소는 `src/state/chat-store.ts:80`.
- **확인 방법:** e2e의 렌더 횟수.

#### STATE-9. 여러 state를 함께 바꾸는 일은 기능 훅 하나가 맡는다 (기본)

- **규칙:** 예: 답변의 요약을 목록에 반영, 채팅 삭제.
- **이유:** 순서가 한 곳에 있어야 한다.
- **예:** `src/state/use-delete-chat.ts:12`의 채팅 삭제, `src/state/use-start-chat.ts:19`의 새 채팅. 답변의 요약은 `src/state/chat-store.ts:227`이 목록에 넘긴다.
- **확인 방법:** 리뷰.

#### STATE-10. effect의 비동기 결과는 지금도 유효할 때만 반영한다 (반드시)

- **규칙:** effect가 다시 돌면 cleanup의 `ignore`로 버리고, 요청을 끊어야 하면 `AbortController`를 쓴다.
- **이유:** 빠르게 채팅을 바꾸면 늦게 온 응답이 지금 화면을 덮는다.
- **예:** `src/state/user.tsx:62`.
- **확인 방법:** e2e: 응답 순서를 고정한 테스트.

#### STATE-11. 사용자에게 속한 state는 사용자가 바뀌면 사라진다 (반드시)

- **규칙:** Provider에 `key={user.id}`, 저장 열쇠에 사용자 id.
- **이유:** 다음 사용자에게 앞 사용자의 채팅이 보이면 정보 유출이다.
- **예:** `src/app.tsx:14`. 초안의 열쇠는 `src/state/drafts.ts:18`.
- **확인 방법:** e2e(F-USER-3).

#### STATE-12. 화면 없이 볼 수 있는 규칙은 순수 함수로 떼어 모듈 테스트한다 (기본)

- **규칙:** 예: 목록 합치기, 날짜 그룹, 대기열 전이.
- **이유:** 모듈 테스트가 e2e보다 훨씬 빠르다.
- **예:** `src/state/chat-list-rules.ts:21`(읽은 것 합치기), `:98`(날짜 그룹). 테스트는 `src/state/chat-list-rules.test.ts`.
- **확인 방법:** 테스트 파일.

#### STATE-13. 목록을 바꾸는 갱신은 함수형으로 한다 (반드시)

- **규칙:** `set(prev => next)`. 서버 응답은 목록을 덮지 않고 합친다. 개수 같은 파생 판단은 갱신 함수 안에서 한다.
- **이유:** 첫 페이지 응답이 늦게 오면 그사이 만든 채팅이 사라질 수 있다.
- **예:** `src/state/chat-list.tsx:77`은 읽은 응답을 함수형 갱신으로 합친다(`src/state/chat-list-rules.ts:21`).
- **확인 방법:** e2e(F-LIST-1).

#### STATE-14. `useSyncExternalStore`의 스냅샷은 바뀌지 않았으면 같은 참조다 (반드시)

- **규칙:** 처음 보는 열쇠에도 상수 하나를 돌려준다.
- **이유:** 읽을 때마다 새 값을 주면 끝없이 다시 그린다.
- **예:** `src/state/chat-store.ts:54`의 상수를 `:86`이 돌려준다.
- **확인 방법:** 모듈 테스트.

#### STATE-15. 사이드바는 목록 요약만 구독한다 (기본)

- **규칙:** 조각마다 바뀌는 값은 그 채팅 화면만 구독한다.
- **이유:** 조각 하나에 사이드바 전체가 다시 그려진다.
- **예:** 사이드바는 `useChatList`만 읽는다. 조각이 바꾸는 값은 `src/state/chats.tsx:71`을 쓰는 채팅 화면만 본다.
- **확인 방법:** e2e의 렌더 횟수(세는 대상이 그려졌다는 단언을 먼저).

## 예외

없음.

## 알려진 차이

없음.

## 변경 기록

- 2026-11-28, STATE-1~STATE-15, DESIGN 9.11절에서 처음 작성. "규칙"과 "이유" 가운데 DESIGN에 없는 문장은 에이전트가 적었다(해석), 9d868a1, 08단계.
- 2026-11-28, STATE-1~STATE-7, STATE-10, 예의 코드 위치를 채움, 9012eba, 08단계.
- 2026-11-28, STATE-1~STATE-15, 승인(사람이 정함). 에이전트가 적은 "규칙"과 "이유" 문장을 함께 승인함, 43369d0, 사람의 승인(보고의 권장안에 "권장대로 하고"라고 답함), 08단계.
- 2026-11-28, STATE-4, 예의 코드 위치를 고침, 4e5d781, 08단계의 화면 점검 뒤.
- 2026-11-29, STATE-1~STATE-4, STATE-7, STATE-9~STATE-13, 예를 09단계의 파일로 채우고 코드 위치를 고침. 범위의 "예정"에서 채팅 목록을 뺌, bc9f6d0, 09단계.
- 2026-11-30, STATE-7, 예의 코드 위치를 고침, 1d6abf4, 09단계.
- 2026-11-30, STATE-1~STATE-3, STATE-7~STATE-9, STATE-11, STATE-14, STATE-15, 예를 채우고 코드 위치를 고침, 98fff81, 10단계.
- 2026-11-30, STATE-1~STATE-3, STATE-7~STATE-9, STATE-15, 예의 코드 위치를 고치고 새 채팅 훅을 더함, a66b20e, 11단계.
- 2026-12-01, STATE-1~STATE-4, STATE-6~STATE-10, STATE-13, STATE-14, 예의 코드 위치를 고치고 STATE-6의 예를 오류의 종류로 바꿈, b7b0f9e, 13단계.

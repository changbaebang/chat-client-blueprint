# components 정책

**상태:** 승인

## 범위

하위 폴더의 역할, 하위 폴더끼리 기대는 방향, 공통 규칙을 정한다.

| 폴더 | 맡는 일 | 맡지 않는 일 | 가져와도 되는 하위 폴더 |
| ---- | ------- | ------------ | ----------------------- |
| `ui` | 화면을 모르는 부품: 버튼, 메뉴, 다이얼로그, 확인 다이얼로그, 툴팁, 토스트, 스켈레톤, 스피너, 아이콘, 리사이즈 손잡이 | 앱 데이터, 서버 요청, 화면 문구 | 없음 |
| `user` | 사용자 고르기 화면, 사용자가 없으면 막는 문 | 지금 사용자 자체(`state/user`) | `ui` |
| `chat` | 채팅 화면, 메시지와 답변, 입력창, 채팅 메뉴, 이름 바꾸기 입력, 따라가기 스크롤 | 화면 사이의 배치, 사이드바 | `ui` |
| `home` | 홈 화면, 찾을 수 없음 화면 | 입력창 자체(`chat`의 것을 쓴다) | `ui`, `chat` |
| `shell` | 앱의 틀: 사이드바, 채팅 목록과 행, 사용자 메뉴, 단축키, 도움말, 화면 경계, 주소에 맞는 화면 고르기 | 각 화면의 내용 | 모두 |

## 가리키는 다른 정책

- 폴더 사이의 의존 방향은 [DESIGN 9.2절](../../docs/DESIGN.md#92-의존-방향), 규칙의 원본은 [DESIGN 9.12절](../../docs/DESIGN.md#912-srccomponents)이다.
- 브라우저 차이는 [DESIGN 7.3절](../../docs/DESIGN.md#73-브라우저-규칙), 접근성은 [3.5절](../../docs/DESIGN.md#35-접근성), 단축키는 [3.4절](../../docs/DESIGN.md#34-단축키)이다.
- 스타일은 [styles 정책](../styles/POLICY.md), 주소와 저장소는 [lib 정책](../lib/POLICY.md)이다.
- 테스트의 층과 작성 규칙은 [DESIGN 11장](../../docs/DESIGN.md#11-테스트)이다.

## 규칙

#### COMP-1. 하위 폴더는 위 표에서 허락한 폴더만 가져온다 (반드시)

- **규칙:** `ui`는 다른 하위 폴더를 가져오지 않고, 나머지는 표의 마지막 칸만 가져온다.
- **이유:** 순환을 막고, 바꿀 때 영향이 미치는 범위를 표로 안다.
- **예:** `src/components/shell/app-shell.tsx:6`~`:10`이 `chat`, `home`, `ui`를 가져오고, `chat`의 `src/components/chat/chat-menu.tsx:3`은 `ui`를 가져온다.
- **확인 방법:** `check:imports`.

#### COMP-2. `ui`의 부품은 props로만 동작한다. state, api, 화면 문구를 모른다 (반드시)

- **규칙:** `ui`는 state와 api를 가져오지 않고, 화면에 보이거나 읽히는 문구를 props로 받는다.
- **이유:** 어디서나 같은 부품을 쓴다.
- **예:** `src/components/ui/toast.tsx:14`의 `dismissLabel`, `src/components/ui/confirm-dialog.tsx:16`의 문구 props.
- **확인 방법:** `check:imports`(가져오기). 문구는 리뷰.

#### COMP-3. 파일 이름은 주로 내보내는 것의 kebab-case이고, 이름 있는 내보내기만 쓴다 (기본)

- **규칙:** `default` 내보내기를 쓰지 않는다.
- **이유:** 찾기 쉽게 한다.
- **예:** `src/components/ui/resize-handle.tsx:17`.
- **확인 방법:** 리뷰.

#### COMP-4. 훅은 그것을 쓰는 화면의 폴더에 둔다. 두 폴더가 쓰면 lib으로 옮긴다 (기본)

- **규칙:** 한 화면의 훅은 그 폴더에, 여러 폴더의 훅은 `src/lib`에 둔다.
- **이유:** 쓰는 곳 가까이 둔다.
- **예:** `src/components/chat/use-chat-actions.ts:24`의 훅은 채팅 메뉴가 있는 폴더에 있다. `shell`도 쓰는 것은 "알려진 차이"를 본다.
- **확인 방법:** 리뷰.

#### COMP-5. 문서 전체에서 요소를 찾는 코드는 앱 전체에 묻는 질문에만 쓴다 (기본)

- **규칙:** `document.querySelector`는 "열린 다이얼로그가 있나" 같은 앱 전체의 질문에만 쓴다. 화면의 요소는 ref로 잡는다.
- **이유:** 같은 화면이 둘 뜨면 엉뚱한 입력창에 포커스가 간다.
- **예:** `src/components/shell/use-shortcuts.ts:7`(열린 다이얼로그나 메뉴), `src/components/ui/focus.ts:41`(셸이 없는 화면의 `h1`. 셸 안에서는 `useScreen`이 받은 ref에서 찾는다). 행의 컨트롤은 ref 안에서 찾는다(`src/components/shell/chat-row.tsx:51`).
- **확인 방법:** 리뷰.

#### COMP-6. 많이 그려지는 목록 항목만 memo로 감싼다 (기본)

- **규칙:** 채팅 행과 끝난 메시지처럼 많이 그려지는 항목만 memo로 감싼다.
- **이유:** 필요한 곳에만 비용을 쓴다.
- **예:** `src/components/shell/chat-row.tsx:27`의 채팅 행과 `src/components/chat/message-view.tsx:17`의 끝난 메시지. 행이 받는 `focus`는 `src/components/shell/chat-list.tsx:68`에서 같은 참조를 지킨다.
- **확인 방법:** e2e의 렌더 횟수.

#### COMP-7. 열고 닫는 UI는 닫힐 때 연 곳으로, 그곳이 사라졌으면 화면의 `h1`로 포커스를 돌려준다 (기본)

- **규칙:** 포커스가 `body`로 떨어지지 않게 한다. 그사이 사용자가 옮긴 포커스는 건드리지 않는다(DESIGN 3.5절).
- **이유:** 포커스가 `body`로 떨어지면 키보드 사용자가 길을 잃는다.
- **예:** `src/components/ui/focus.ts:29`, 쓰는 곳은 `src/components/ui/dialog.tsx:25`, `menu.tsx:65`, `toast.tsx:64`. 포커스를 쥔 채 사라질 수 있는 부품은 `src/components/ui/focus.ts:53`의 훅을 쓴다(`src/components/shell/chat-row.tsx:32`, `src/components/chat/chat-screen.tsx:88`, `src/components/ui/resize-handle.tsx:22`, `src/components/home/not-found.tsx:10`). 자리를 옮긴 행은 `src/components/shell/chat-row.tsx:51`이 포커스를 받고, 사라지거나 꺼지는 버튼은 먼저 옮긴다(`src/components/chat/composer.tsx:47`, `src/components/chat/message-list.tsx:55`).
- **확인 방법:** e2e.

#### COMP-8. 글 입력에서 Enter를 처리하는 곳은 모두 조합 중을 거른다 (반드시)

- **규칙:** DESIGN 7.3절의 조건으로 거른다.
- **이유:** 한글 마지막 글자가 두 번 들어가거나 조합 중에 보내진다.
- **예:** `src/components/user/user-picker.tsx:111`, `src/components/chat/chat-name-input.tsx:43`, `src/components/chat/composer.tsx:66`.
- **확인 방법:** e2e.

#### COMP-9. 사용자 글과 답변을 HTML 문자열로 넣지 않는다 (반드시)

- **규칙:** `dangerouslySetInnerHTML`을 쓰지 않는다. Markdown은 `lib/markdown.tsx`가 React 요소로만 그린다. 링크는 `http`, `https`, `mailto`만 살리고 새 탭과 `rel="noopener noreferrer"`다.
- **이유:** XSS. `javascript:` 링크도 막는다.
- **예:** `src/lib/markdown.tsx:90`의 프로토콜 제한과 `:103`의 링크. 사용자 글은 `src/components/chat/message-view.tsx:17`이 글자로만 그린다.
- **확인 방법:** 리뷰. 답변을 그리는 단계의 e2e는 `<img onerror>`와 `javascript:` 링크가 든 답이 글자로 보이는지 본다.

## 예외

없음.

## 알려진 차이

- COMP-4: `chat/use-chat-actions.ts`는 `chat`과 `shell`이 함께 쓰지만 `chat`에 둔다. state와 `ui`의 토스트를 가져와서 `src/lib`으로 옮길 수 없다(LIB-1). (사람이 정함, 2026-11-30)

## 변경 기록

- 2026-11-28, COMP-1~COMP-9, DESIGN 9.12절에서 처음 작성, de88070, 04단계.
- 2026-11-28, COMP-1~COMP-9, 승인(사람이 정함), 4159db4, 사람의 승인, 04단계.
- 2026-11-28, COMP-5, COMP-7, COMP-8, 예의 코드 위치를 고침, 9012eba, 08단계.
- 2026-11-28, COMP-8, 예의 코드 위치를 고침, 4e5d781, 08단계의 화면 점검 뒤.
- 2026-11-29, COMP-1, COMP-4~COMP-8, 예를 09단계의 파일로 채우고 코드 위치를 고침. COMP-4의 알려진 차이를 더함(해석), bc9f6d0, 09단계.
- 2026-11-30, COMP-4~COMP-7, 예의 코드 위치를 고침. COMP-7의 예에 사라지는 부품의 훅을 더함, 1d6abf4, 09단계.
- 2026-11-30, COMP-4, 알려진 차이를 승인(사람이 정함), 6001978, 사람의 승인(보고의 권장안에 "권장대로 하고"라고 답함), 09단계.
- 2026-11-30, COMP-5~COMP-9, 예를 채우고 코드 위치를 고침, 98fff81, 10단계.
- 2026-11-30, COMP-5~COMP-8, 예의 코드 위치를 고침, a66b20e, 11단계.
- 2026-12-01, COMP-1, COMP-2, COMP-4~COMP-8, 예의 코드 위치를 고침, b7b0f9e, 13단계.
- 2026-12-01, COMP-1, COMP-3, COMP-5, COMP-7, 예의 코드 위치를 고침, 08b4349, 14단계.

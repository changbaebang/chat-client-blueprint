# 08단계 화면 점검

- 날짜: 2026-11-28. 기준: [DESIGN 3.7절](../../../DESIGN.md#37-화면-품질).
- 캡처: 이 폴더의 270장(45가지 화면과 상태, 밝음과 어두움, 1280x800, 1024x700, 1280x480). Chromium, `SCREENS_STAGE=08 bun run test:screens`. "고칠 것" 1~3을 고친 뒤 `4e5d781`에서 다시 찍어 6 passed. 그 앞의 한 번은 Chromium의 `Unable to capture screenshot` 오류로 1건이 실패했고, 한 번 다시 돌려 통과했다.
- 목록의 사용자가 많음, 긴 이름, 만들기의 실패와 진행 중은 요청을 가로채 만든 화면이다.
- 에이전트가 본 방법: 처음 점검에서 사용자 화면과 상태, 홈, 사이드바, 찾을 수 없음은 모든 테마와 창 크기를 모아 보기로 축소해 봤다. 고친 뒤에는 `users-empty`, `users-loading`, `users-load-failed`, `users-many`, `users-name-taken`, `users-create-failed`, `users-list-focus`, `home-after-keyboard-create`만 다시 봤다. 견본 화면(`parts-*`)의 캡처는 보지 않았다. 글자 하나하나의 확인은 사람의 몫이다.
- 측정: 처음 점검의 값은 테스트 서버에 임시 Playwright 파일을 돌려 재고 지웠다. 고친 것은 `src/components/user/user-picker.e2e.ts`가 세 엔진에서 본다.

## 점검표

"본 것"과 "판정"은 고친 뒤의 상태이고 에이전트가 적은 것이다. 파일 이름은 대표 하나를 링크했다.

| ID | 캡처 파일 | 본 것 | 판정 | 사람 확인 |
| -- | --------- | ----- | ---- | --------- |
| UX-1 | [users-loading](users-loading-light-1280x800.png), [users-empty](users-empty-light-1280x800.png), [users-load-failed](users-load-failed-light-1280x800.png), [users-create-failed](users-create-failed-light-1280x800.png), [chat-unknown-user](chat-unknown-user-light-1280x800.png), [app-loading](app-loading-light-1280x800.png) | 3.3절의 사용자 상태(401, 읽는 중, 읽기 실패, 목록의 로딩, 비었음, 실패, 만들기 실패)에 실제 화면이 있다. 사용자 읽기 실패는 고르기 화면이라 따로 찍지 않았다. **견본 화면(`/dev/ui.html`)에는 이 상태들이 없다** | 고칠 것(4번, 15단계) | 확인(2026-11-28) |
| UX-2 | 없음 | 참고 캡처(`../reference/`)가 없어 나란히 보지 못했다([compare.md](../compare.md)) | 사람이 볼 것 | 확인(2026-11-28). 참고 캡처가 없는 채로다 |
| UX-3 | [users-list](users-list-light-1280x800.png) | 새 CSS의 간격, 글자 크기, 반지름은 토큰이다. 고르기 상자의 높이는 간격 토큰의 10배이고, 버튼 안쪽 포커스 선의 `-2px`는 메뉴 항목과 같은 값이다. 입력 글자(15px)가 버튼 글자(13px)보다 크다(04단계의 입력 부품) | 맞음 | 확인(2026-11-28) |
| UX-4 | [hover](users-list-hover-light-1280x800.png), [active](users-list-active-light-1280x800.png), [focus](users-list-focus-light-1280x800.png), [메뉴 항목](home-user-menu-keyboard-narrow-light-1280x800.png), [메뉴 버튼](home-user-menu-button-focus-light-1280x800.png), [비활성](users-creating-light-1280x800.png) | 사용자 버튼, 이름 입력, Create user, Try again, 메뉴 버튼, 메뉴 항목은 hover, active, 키보드 포커스에서 쉬는 모양과 값이 다르다(두 테마, 고치기 전에 잼). Create user의 비활성은 투명도 0.5다. 밝은 테마의 hover는 옅다 | 사람이 볼 것 | 확인(2026-11-28) |
| UX-5 | [users-long-names](users-long-names-light-1024x700.png), [home-long-name](home-long-name-light-1280x800.png), [띄어쓰기 없는 이름](home-after-keyboard-create-light-1024x700.png) | 40자 이름(띄어쓰기 없는 영문과 한글 포함)은 고르기 화면과 사이드바에서 말줄임, 인사말에서 줄바꿈이다. 넘침은 `user-picker.e2e.ts`가 1024x700에서 잰다. 고르기 화면에서는 잘린 이름의 전체를 볼 방법이 없다 | 맞음 | 확인(2026-11-28) |
| UX-6 | [users-loading](users-loading-light-1280x800.png)과 [users-many](users-many-light-1280x800.png), [users-name-taken](users-name-taken-light-1280x800.png) | 목록이 로딩, 0명, 1명, 16명, 읽기 실패로 바뀌어도 제목과 이름 입력의 위치가 같다(1280x800과 1280x480). 오류 문구가 뜨고 사라져도 제목, 입력, 첫 사용자 버튼이 움직이지 않는다. 창 크기마다 위치는 다르다 | 맞음(2번을 고침) | 확인(2026-11-28) |
| UX-7 | 아래 문구 표 | 실패 문구는 "Couldn't"로 시작하고 다시 하는 말은 "Try again"이다. 모르는 사용자라 고르기 화면에 온 때는 이유를 말하지 않는다. "That name is taken"(F-USER-1의 말)은 다음 행동을 말하지 않는다 | 고칠 것(5번, 13단계) | 확인(2026-11-28) |
| UX-8 | [users-many](users-many-light-1280x480.png), [menu](home-collapsed-user-menu-open-light-1280x480.png) | 세 창 크기에서 제목, 입력, 버튼이 창 안이다. 사용자 20명의 목록은 안에서 스크롤하고, 세 창 크기의 캡처에서 아래 항목이 중간에 잘려 보인다. 메뉴는 접힘, 너비 200, 400에서 창 안이다(e2e) | 맞음 | 확인(2026-11-28) |
| UX-9 | [users-name-taken 어두움](users-name-taken-dark-1280x800.png), [users-creating 어두움](users-creating-dark-1280x800.png) | 두 테마의 구성이 같고, 쓰는 색 토큰 조합의 대비 검사(`contrast.e2e.ts`)가 통과했다. 어두운 테마의 비활성 Create user는 글자가 흐리다(비활성은 재지 않는 규칙) | 사람이 볼 것 | 확인(2026-11-28) |
| UX-10 | 이 문서 | 사람이 캡처를 보고 이 표와 아래 칸에 체크한다 | 사람이 볼 것 | 확인(2026-11-28) |

## 흐름을 따라가며 본 것

처음 점검은 Chromium, 1280x800, 데이터가 빈 테스트 서버에서 순서대로 했다. 고친 부분은 e2e의 결과로 바꿔 적었다.

| 흐름 | 본 것 |
| ---- | ----- |
| 처음 들어와 사용자 만들기 | 주소가 `/users`, 탭 제목 "Choose a user", "No users yet", 이름 입력에 포커스. Enter로 만들면 인사말로 가고 인사말에 포커스가 간다(테두리 없음) |
| 같은 이름으로 만들기 | "That name is taken"이 입력 아래의 비워 둔 줄에 뜨고 입력은 남는다. 다른 것은 움직이지 않는다. 치기 시작하면 사라진다 |
| 있는 사용자 고르기 | 마우스는 한 번. 키보드는 입력에서 Tab으로 목록에 닿는다 |
| 사용자 메뉴로 바꾸기 | 메뉴가 위로 열리고, 고르면 `/users`와 이름 입력의 포커스 |
| 모르는 사용자로 채팅 주소 열기 | 설명 없이 고르기 화면. 고르면 그 주소로 돌아가고 "Page not found"다(채팅 화면은 10단계) |

## 잰 것

| 무엇 | 결과 |
| ---- | ---- |
| 실패한 뒤의 포커스(세 엔진) | 고치기 전: Create user를 눌러 실패, Try again이 성공, Try again이 다시 실패의 여섯 경우 모두 `body`. 고친 뒤: 모두 이름 입력(e2e) |
| 입력칸의 위치(1280x800, Chromium, 고치기 전) | 목록이 오면 461에서 441(없음), 447(1명), 507(4명), 591(16명). 오류 문구에 14px, Try again 성공에 20px. 고친 뒤에는 같다(e2e) |
| 홈의 Tab 이동 | Chromium, Firefox는 접기, New chat, 사용자 메뉴, 크기 조절 손잡이. WebKit은 New chat을 지나친다(04단계에서 15단계로 넘긴 것) |
| 고르기 화면의 Tab(세 엔진) | 이름 입력, 첫 사용자. 목록이 스크롤될 때 Firefox가 목록 상자에 멈추는 것을 고치는 중에 찾아 함께 고쳤다(e2e) |
| 새로고침할 때 로딩 표시가 보이는 시간(개발 서버, 5번, 고치기 전) | Chromium 9~22ms, Firefox 48~112ms, WebKit 74~84ms |

## 문구 표 (UX-7)

| 상황 | 문구 | 다음 행동 |
| ---- | ---- | --------- |
| 고르기 화면 | Choose a user / New user name / Create user | 고르거나 만든다 |
| 지금 사용자를 읽는 중 | (화면 읽기) Loading | 없음 |
| 사용자 목록을 읽는 중 | (화면 읽기) Loading users | 없음 |
| 사용자가 없음 | No users yet | 위의 입력 |
| 사용자 목록 실패 | Couldn't load users | Try again |
| 같은 이름 | That name is taken | 문구에 없음 |
| 만들기 실패 | Couldn't create the user. Try again. | Create user를 다시 누른다 |
| 모르는 사용자(401) | 없음 | 고른다 |
| 사용자 메뉴 | (화면 읽기) User menu / Switch user | 고르기 화면 |
| 채팅 목록이 비었음(04단계) | No chats yet | New chat |
| 채팅 읽기 실패(견본, 04단계) | Couldn't open this chat | Try again |

## 고칠 것

결정은 2026-11-28에 사람이 했다(권장안에 "권장대로").

| 번호 | 무엇 | 어디 | 결정 |
| ---- | ---- | ---- | ---- |
| 1 | 실패한 뒤와 Try again 뒤에 포커스가 `body`로 간다(DESIGN 3.5절) | `src/components/user/user-picker.tsx` | 08단계에서 고침(`4e5d781`까지). 두 경우 모두 이름 입력으로 간다 |
| 2 | 고르기 화면이 내용에 따라 위아래로 움직인다(UX-6) | `user-picker.tsx`, `src/styles/user.css` | 08단계에서 고침. 높이가 정해진 상자를 가운데 두고, 이름 입력을 목록 위로, 문구의 한 줄을 비워 둔다 |
| 3 | 키보드로 만든 뒤 인사말 전체에 포커스 테두리가 생긴다 | `src/styles/base.css` | 08단계에서 고침. 코드가 포커스를 준 `h1`에는 그리지 않는다 |
| 4 | 견본 화면에 사용자 고르기의 상태가 없다(UX-1) | `dev/ui.tsx` | 15단계 |
| 5 | 모르는 사용자라 고르기 화면에 온 이유를 말하지 않는다(UX-7) | `src/components/user` | 13단계. 문구를 DESIGN 3.3절에 먼저 정한다 |

## 사람이 볼 것

- 사용자가 많을 때 목록에 더 있다는 것이 보이는지([1280x800의 20명](users-many-light-1280x800.png)). 지금 창 크기들에서는 아래 항목이 잘려 보인다. 다른 높이는 보지 않았고, 캡처는 스크롤 막대를 숨기고 찍는다.
- 고친 뒤의 배치: 입력과 목록 사이가 문구 한 줄만큼 넓고([목록](users-list-focus-light-1280x800.png)), 사용자가 적으면 내용이 창의 가운데보다 위에 있다.
- 고르기 화면의 제목은 왼쪽, 홈과 찾을 수 없음의 제목은 가운데다.
- 새로고침마다 로딩 표시가 잠깐 보인다.

## 사람의 확인

- [x] 캡처를 열어 보고 점검표의 "사람 확인"을 채웠다
- [x] "고칠 것"의 결정을 적었다(2026-11-28)
- [x] 직접 확인 7, 8번([test-plan.md](../../../test-plan.md#5-직접-확인-목록))을 했다

확인한 날짜, 브라우저와 버전: 2026-11-28, Chrome(버전은 받지 않음). 범위는 사람의 답이다: 캡처와 점검표, 직접 확인 7번과 8번.

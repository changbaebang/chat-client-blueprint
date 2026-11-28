# 08단계 화면 점검

- 날짜: 2026-11-28. 기준: [DESIGN 3.7절](../../../DESIGN.md#37-화면-품질).
- 캡처: 이 폴더의 270장(45가지 화면과 상태, 밝음과 어두움, 1280x800, 1024x700, 1280x480). Chromium, `SCREENS_STAGE=08 bun run test:screens`, 6 passed. 앱 코드는 `8a7bd11`이고, `@screens`에 상태를 더해 찍었다.
- 목록의 사용자가 많음, 긴 이름, 만들기의 실패와 진행 중은 요청을 가로채 만든 화면이다.
- 에이전트가 본 방법: 사용자 화면과 상태, 홈, 사이드바, 찾을 수 없음은 모든 테마와 창 크기를 모아 보기로 축소해 봤다. 견본 화면(`parts-*`)의 캡처는 이번에 보지 않았다. 글자 하나하나의 확인은 사람의 몫이다.
- 측정: 테스트 서버에 임시 Playwright 파일을 돌려 재고 지웠다. 위치, 창 밖, hover와 포커스의 값은 Chromium, Tab 이동, 실패 뒤의 포커스, 로딩 표시 시간은 세 엔진이다.

## 점검표

"본 것"과 "판정"은 에이전트가 적은 것이다. 파일 이름은 대표 하나를 링크했다.

| ID | 캡처 파일 | 본 것 | 판정 | 사람 확인 |
| -- | --------- | ----- | ---- | --------- |
| UX-1 | [users-loading](users-loading-light-1280x800.png), [users-empty](users-empty-light-1280x800.png), [users-load-failed](users-load-failed-light-1280x800.png), [users-create-failed](users-create-failed-light-1280x800.png), [chat-unknown-user](chat-unknown-user-light-1280x800.png), [app-loading](app-loading-light-1280x800.png) | 3.3절의 사용자 상태(401, 읽는 중, 읽기 실패, 목록의 로딩, 비었음, 실패, 만들기 실패)에 실제 화면이 있다. 사용자 읽기 실패는 고르기 화면이라 따로 찍지 않았다. **견본 화면(`/dev/ui.html`)에는 이 상태들이 없다** | 고칠 것(4번) | |
| UX-2 | 없음 | 참고 캡처(`../reference/`)가 없어 나란히 보지 못했다([compare.md](../compare.md)) | 사람이 볼 것 | |
| UX-3 | [users-list](users-list-light-1280x800.png) | 새 CSS의 간격, 글자 크기, 반지름은 토큰이다. 토큰이 아닌 값은 목록 높이 `40vh`와 버튼 안쪽 포커스 선의 `-2px`(메뉴 항목과 같은 값)다. 고르기 화면의 입력 글자(15px)가 버튼 글자(13px)보다 크다(04단계의 입력 부품) | 맞음 | |
| UX-4 | [hover](users-list-hover-light-1280x800.png), [active](users-list-active-light-1280x800.png), [focus](users-list-focus-light-1280x800.png), [메뉴 항목](home-user-menu-keyboard-narrow-light-1280x800.png), [메뉴 버튼](home-user-menu-button-focus-light-1280x800.png), [비활성](users-creating-light-1280x800.png) | 사용자 버튼, 이름 입력, Create user, Try again, 메뉴 버튼, 메뉴 항목은 hover, active, 키보드 포커스에서 쉬는 모양과 값이 다르다(두 테마). Create user의 비활성은 투명도 0.5다. 밝은 테마의 hover는 옅다 | 사람이 볼 것 | |
| UX-5 | [users-long-names](users-long-names-light-1024x700.png), [home-long-name](home-long-name-light-1280x800.png), [띄어쓰기 없는 이름](home-after-keyboard-create-light-1024x700.png) | 40자 이름(띄어쓰기 없는 영문과 한글 포함)은 고르기 화면과 사이드바에서 말줄임, 인사말에서 줄바꿈이다. 넘침은 `user-picker.e2e.ts`가 1024x700에서 잰다. 고르기 화면에서는 잘린 이름의 전체를 볼 방법이 없다 | 맞음 | |
| UX-6 | [users-loading](users-loading-light-1280x800.png)과 [users-many](users-many-light-1280x800.png), [users-name-taken](users-name-taken-light-1280x800.png) | **고르기 화면이 가운데 맞춤이라 내용이 바뀔 때마다 위아래로 움직인다.** 1280x800에서 입력칸은 목록이 오면 461에서 441(없음), 447(1명), 507(4명), 591(16명)로, 오류 문구가 뜨면 14px 위로(지우면 되돌아옴), Try again이 성공하면 20px 아래로 간다. 포커스를 받은 입력칸이 치는 동안 옮겨 간다 | 고칠 것(2번) | |
| UX-7 | 아래 문구 표 | 실패 문구는 "Couldn't"로 시작하고 다시 하는 말은 "Try again"이다. 모르는 사용자라 고르기 화면에 온 때는 이유를 말하지 않는다. "That name is taken"(F-USER-1의 말)은 다음 행동을 말하지 않는다 | 고칠 것(5번) | |
| UX-8 | [users-many](users-many-light-1280x480.png), [menu](home-collapsed-user-menu-open-light-1280x480.png) | 세 창 크기에서 사용자 20명과 오류 문구가 있어도 제목, 입력, 버튼, 문구, 목록이 창 안이고 가로 넘침이 0이다. 메뉴는 접힘, 너비 200, 400에서 창 안이다(e2e). 긴 목록은 안에서 스크롤한다 | 맞음 | |
| UX-9 | [users-name-taken 어두움](users-name-taken-dark-1280x800.png), [users-creating 어두움](users-creating-dark-1280x800.png) | 두 테마의 구성이 같고, 쓰는 색 토큰 조합의 대비 검사(`contrast.e2e.ts`)가 통과했다. 어두운 테마의 비활성 Create user는 글자가 흐리다(비활성은 재지 않는 규칙) | 사람이 볼 것 | |
| UX-10 | 이 문서 | 사람이 캡처를 보고 이 표와 아래 칸에 체크한다 | 사람이 볼 것 | |

## 흐름을 따라가며 본 것

Chromium, 1280x800, 데이터가 빈 테스트 서버에서 순서대로 했다.

| 흐름 | 본 것 |
| ---- | ----- |
| 처음 들어와 사용자 만들기 | 주소가 `/users`, 탭 제목 "Choose a user", "No users yet", 이름 입력에 포커스. Enter로 만들면 인사말로 간다. **인사말 전체에 파란 포커스 테두리가 생긴다**([캡처](home-after-keyboard-create-light-1280x800.png)). 마우스로 고르면 테두리가 없다 |
| 같은 이름으로 만들기 | "That name is taken"이 입력 아래에 뜨고 입력은 남는다. 화면이 14px 올라간다. 치기 시작하면 문구가 사라지고 되돌아온다 |
| 있는 사용자 고르기 | 마우스는 한 번. 키보드는 입력에서 Shift+Tab으로 거꾸로 가야 목록에 닿는다. 앞으로 Tab은 Create user 다음에 페이지를 벗어난다 |
| 사용자 메뉴로 바꾸기 | 메뉴가 위로 열리고, 고르면 `/users`와 이름 입력의 포커스 |
| 모르는 사용자로 채팅 주소 열기 | 설명 없이 고르기 화면. 고르면 그 주소로 돌아가고 "Page not found"다(채팅 화면은 10단계) |

## 잰 것

| 무엇 | 결과 |
| ---- | ---- |
| 실패한 뒤의 포커스(세 엔진) | Create user를 마우스나 키보드로 눌러 실패, Try again이 성공, Try again이 다시 실패: **여섯 경우 모두 `body`**. 입력칸에서 Enter로 만들다 실패하면 입력에 남는다 |
| 홈의 Tab 이동 | Chromium, Firefox는 접기, New chat, 사용자 메뉴, 크기 조절 손잡이. WebKit은 New chat을 지나친다(04단계에서 15단계로 넘긴 것) |
| 새로고침할 때 로딩 표시가 보이는 시간(개발 서버, 5번) | Chromium 9~22ms, Firefox 48~112ms, WebKit 74~84ms |

## 문구 표 (UX-7)

| 상황 | 문구 | 다음 행동 |
| ---- | ---- | --------- |
| 고르기 화면 | Choose a user / New user name / Create user | 고르거나 만든다 |
| 지금 사용자를 읽는 중 | (화면 읽기) Loading | 없음 |
| 사용자 목록을 읽는 중 | (화면 읽기) Loading users | 없음 |
| 사용자가 없음 | No users yet | 아래 입력 |
| 사용자 목록 실패 | Couldn't load users | Try again |
| 같은 이름 | That name is taken | 문구에 없음 |
| 만들기 실패 | Couldn't create the user. Try again. | Create user를 다시 누른다 |
| 모르는 사용자(401) | 없음 | 고른다 |
| 사용자 메뉴 | (화면 읽기) User menu / Switch user | 고르기 화면 |
| 채팅 목록이 비었음(04단계) | No chats yet | New chat |
| 채팅 읽기 실패(견본, 04단계) | Couldn't open this chat | Try again |

## 고칠 것

"권장"은 에이전트의 안이다. "결정"은 사람이 정한다.

| 번호 | 무엇 | 어디 | 권장 | 결정 |
| ---- | ---- | ---- | ---- | ---- |
| 1 | 실패한 뒤와 Try again 뒤에 포커스가 `body`로 간다(DESIGN 3.5절, COMP-7). 누른 버튼이 비활성이 되거나 사라진다 | `src/components/user/user-picker.tsx` | 08단계. 실패하면 이름 입력으로, Try again은 입력이나 다시 나온 버튼으로 | |
| 2 | 고르기 화면이 내용에 따라 위아래로 움직인다(UX-6) | `src/components/user/user-picker.tsx`, `src/styles/user.css` | 08단계. 상자를 위에서부터 놓고, 이름 입력을 목록 위로 올리고, 오류 문구의 한 줄을 미리 둔다. 입력에서 앞으로 Tab해 목록에 닿게 되기도 한다 | |
| 3 | 키보드로 만든 뒤 인사말 전체에 포커스 테두리가 생긴다 | `src/styles/base.css` | 08단계. 코드가 포커스를 준 제목에는 테두리를 그리지 않는다. 포커스 위치는 눈에 보이지 않게 된다 | |
| 4 | 견본 화면에 사용자 고르기의 상태가 없다(UX-1) | `dev/ui.tsx` | 15단계 | |
| 5 | 모르는 사용자라 고르기 화면에 온 이유를 말하지 않는다(UX-7) | `src/components/user` | 13단계. 문구를 DESIGN 3.3절에 먼저 정해야 한다 | |

## 사람이 볼 것

- 사용자가 많으면 목록이 항목 경계에서 끝난 것처럼 보인다([1280x800에서 20명 중 8명](users-many-light-1280x800.png)). 캡처는 스크롤 막대를 숨기고 찍는다. 실제 브라우저에서 막대가 보이는지는 확인하지 못했다.
- 고르기 화면의 제목은 왼쪽, 홈과 찾을 수 없음의 제목은 가운데다.
- 새로고침마다 로딩 표시가 잠깐 보인다.

## 사람의 확인

- [ ] 캡처를 열어 보고 점검표의 "사람 확인"을 채웠다
- [ ] "고칠 것"의 결정을 적었다
- [ ] 직접 확인 7, 8번([test-plan.md](../../../test-plan.md#5-직접-확인-목록))을 했다

확인한 날짜, 브라우저와 버전:

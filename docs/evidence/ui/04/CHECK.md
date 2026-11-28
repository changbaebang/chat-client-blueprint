# 04단계 화면 점검

- 날짜: 2026-11-28. 기준: [DESIGN 3.7절](../../../DESIGN.md#37-화면-품질).
- 캡처: 이 폴더의 138장(23가지 화면과 상태, 밝음과 어두움, 1280x800, 1024x700, 1280x480). Chromium, `SCREENS_STAGE=04 bun run test:screens`, 6 passed. 검토 지적을 고친 뒤 다시 찍었다.
- 에이전트가 본 방법: 앱 화면과 열린 상태(메뉴, 툴팁, 다이얼로그, 토스트)는 모든 테마와 창 크기를 모아 보기로 축소해 봤다. 부품 절은 1024x700의 두 테마만 봤다. 글자 하나하나의 확인은 사람의 몫이다.
- 측정: 개발 서버를 따로 띄워 Tab 이동(세 엔진), 가로 넘침과 열린 것의 위치(Chromium)를 쟀다.

## 점검표

**04단계는 사람의 UX 확인(UX-10)을 생략한다(사람이 정함, 2026-11-28). 이 단계만의 예외다.** 표의 "본 것"과 "판정"은 에이전트가 적은 것이고 사람이 확인한 것이 아니다.

파일 이름의 `*`는 `<테마>-<창 크기>`다. 대표 파일 하나를 링크했다.

| ID | 캡처 파일 | 본 것 | 판정 | 사람 확인 |
| -- | --------- | ----- | ---- | --------- |
| UX-1 | [parts-states-*](parts-states-light-1024x700.png) | 3.3절의 상황 11개 중 9개의 모양이 견본 화면에 있다. 401(사용자 고르기 화면, 08단계)과 서버가 꺼짐(13단계)은 없다 | 사람이 볼 것 | 생략 |
| UX-2 | 없음 | 비교 대상은 claude.ai다(사람이 정함). 참고 캡처(`../reference/`)가 아직 없어 나란히 보지 못했다 | 사람이 볼 것 | 생략 |
| UX-3 | [parts-type-*](parts-type-light-1024x700.png) | `base.css`, `ui.css`, `shell.css`의 간격, 글자 크기, 줄 높이, 반지름은 모두 토큰이다(px 숫자는 테두리, 포커스 선, 1px 숨김뿐). 견본의 "Retry"는 칸 너비로 늘어나고 "Try again"은 글 너비다 | 15단계로(3번) | 생략 |
| UX-4 | [hover](parts-buttons-hover-light-1024x700.png), [active](parts-buttons-active-light-1024x700.png), [focus](parts-buttons-focus-light-1024x700.png) | 보조 버튼의 hover, active, focus-visible과 모든 버튼의 disabled가 보인다. 밝은 테마의 hover와 active는 차이가 작다. Tab 포커스는 닿은 모든 곳에 선이 있었다(세 엔진). 다른 부품의 hover와 active는 캡처하지 않았다 | 사람이 볼 것 | 생략 |
| UX-5 | [parts-long-*](parts-long-light-1024x700.png) | 120자 제목과 40자 이름은 말줄임, 띄어쓰기 없는 낱말은 줄바꿈. 1024에서 넘침 없음(e2e). 긴 코드 블록과 8,000자 입력은 아직 그 화면이 없다 | 맞음 | 생략 |
| UX-6 | [parts-menu-open-*](parts-menu-open-light-1280x800.png) | 메뉴, 다이얼로그, 확인 다이얼로그, 토스트를 열어도 기준 버튼의 위치가 그대로였다(세 창 크기). 사이드바 접기 같은 의도한 이동은 재지 않았다 | 맞음 | 생략 |
| UX-7 | 아래 문구 표 | 실패를 알리는 문구가 모두 "Couldn't"로 시작하거나 DESIGN 3.3절의 말이다(1번을 고쳤다. e2e) | 맞음 | 생략 |
| UX-8 | [home-wide-sidebar-*](home-wide-sidebar-light-1024x700.png), [parts-confirm-open-*](parts-confirm-open-light-1280x480.png) | 세 창 크기에서 홈, 찾을 수 없음, 견본 화면의 가로 넘침 0. 메뉴, 다이얼로그, 토스트, 사이드바 툴팁(너비 200, 400, 접힘)이 창 안에 있었다. 낮은 창의 세로 스크롤은 견본 화면에서 정상이다 | 맞음 | 생략 |
| UX-9 | [home-default-dark-*](home-default-dark-1280x800.png) | 두 테마의 대비 검사 통과(토큰 조합). 어두운 테마에서 홈 입력 자리의 테두리가 거의 안 보인다(꾸밈 선) | 사람이 볼 것 | 생략 |
| UX-10 | 이 문서 | 사람이 캡처를 보고 이 표와 아래 칸에 체크한다 | 사람이 볼 것 | 생략 |

## 흐름을 따라가며 잰 것

| 흐름 | 결과 |
| ---- | ---- |
| 견본 화면을 Tab으로 지나가기 | Chromium, Firefox, WebKit에서 22개 중 22개에 닿았고 모두 포커스 선이 있었다 |
| 홈을 Tab으로 지나가기 | Chromium, Firefox는 3개 중 3개. **WebKit은 2개: "New chat" 링크를 지나친다** |
| 메뉴와 다이얼로그 열고 닫기 | 창 안에 열리고 배경이 밀리지 않았다. 키보드와 포커스 복귀는 e2e가 본다 |
| 사이드바 너비와 접기 | 200, 400, 접힘에서 넘침 없음. 너비 캡처의 파란 선은 손잡이의 포커스 표시다 |
| 빈 목록, 홈, 찾을 수 없음 | 두 테마와 세 창 크기에서 잘림 없음 |

## 문구 표 (UX-7)

| 상황 | 문구 | 다음 행동 |
| ---- | ---- | --------- |
| 목록이 비었다 | No chats yet | 없음(New chat 버튼이 위에 있다) |
| 목록 다음 페이지 실패 | Couldn't load more | Retry |
| 채팅 읽기 실패 | Couldn't open this chat | Try again |
| 전송 전 실패(견본) | This chat is already answering. Your message is back in the box. | 입력창에 돌아온 글 |
| 답변이 멈춤 | Stopped | 없음 |
| 답변 실패 | The answer failed | 없음(10단계의 안내가 붙는다) |
| 화면 렌더 실패 | Something went wrong | Reload |
| 없는 주소 | Page not found / There is nothing at this address. | Go to home |
| 오류 토스트(견본) | Couldn't pin this chat | 닫기 |

"Retry"와 "Try again"은 DESIGN 3.3절이 상황마다 정한 말이다.

## 고칠 것

결정은 2026-11-28에 사람이 했다.

| 번호 | 무엇 | 어디 | 결정 |
| ---- | ---- | ---- | ---- |
| 1 | 오류 토스트 견본의 "Could not pin this chat"을 "Couldn't pin this chat"으로 | `dev/ui.tsx` | 04단계에서 고침 |
| 2 | WebKit에서 Tab이 "New chat" 링크를 지나친다. Safari의 기본 동작으로 보이지만 실제 Safari에서는 확인하지 못했다 | `src/components/shell/sidebar.tsx` | 15단계 |
| 3 | 견본의 "Retry"와 "Try again"의 버튼 너비가 다르다 | `dev/ui.tsx`. 실제 화면은 09, 10단계 | 15단계 |
| 4 | 토스트가 둘 이상이면 짧은 토스트의 닫기 버튼이 오른쪽 끝에 붙지 않는다([parts-toast-error](parts-toast-error-light-1024x700.png)). 다시 찍은 캡처에서 봤다 | `src/styles/ui.css`의 `.toast` | 15단계 |

## 검토에서 더 고친 것

- `ghost` 버튼 변형은 스타일이 없어 보조 버튼과 같았다. 변형을 없앴다.
- "찾을 수 없음" 캡처가 접은 사이드바로 찍혔다. 저장된 설정을 지우고 찍는다.

## 사람의 확인

- 생략: 2026-11-28, 사람이 정함. 캡처와 위 표를 체크하지 않았다.
- 생략을 정하기 전에 "열어서 봤어, 문제 없어 보여"라고 말했다. 무엇을 어느 브라우저에서 열었는지는 기록이 없다.

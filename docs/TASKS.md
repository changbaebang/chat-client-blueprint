# 단계 상태

진행 방식: 기본

진행 방식은 기본, 빠른 모드, 가벼운 주기 중 사람이 고른다([DESIGN 10.5절](DESIGN.md#105-브랜치와-커밋)). 에이전트는 이 줄을 따른다.

**안정 기준(AGENTS.md 14장):** `main`은 언제든 내보낼 수 있어야 한다. 항목(결정과 이유가 문서에 있다), 반영(합류 전 실행이 통과했다), 마일스톤(세 엔진 전체가 통과했다. 첫 마일스톤은 17단계) 세 단위로 본다. `main`의 이 표에 "진행"은 없다. 명세만 합쳐지고 구현 전인 항목은 "명세"로 둔다.

상태는 대기, 진행, 명세, 반영, 안 함이다.

| 단계 | 이름 | 브랜치 | 상태 | main 해시 | 메모 |
| ---- | ---- | ------ | ---- | --------- | ---- |
| 00 | 환경 준비 | 없음 | 반영 | | 파일을 만들지 않는 단계 |
| 01 | 저장소와 에이전트 규칙 | main | 반영 | d613a8d | 해시는 02단계 브랜치의 첫 커밋에서 채웠다 |
| 02 | 패키지와 도구 | stage/02-packages | 반영 | e9cdc93 | 2026-11-19 합류 전 실행(e9cdc93, Bun 1.4.4): `check` 45 pass 0 fail, `test:e2e` 2 passed(8.1초), `test:e2e:build` 2 passed(7.2초). 알려진 한계: `check:imports`는 JSX 글자 속 작은따옴표나 `/`를 그 줄 끝까지 문자열로 읽는다(READING 02) |
| 03 | 계약 | stage/03-contracts | 반영 | b9c843f | 2026-11-28 합류 전 실행(b9c843f, Bun 1.4.4): `check` 53 pass 0 fail, `test:e2e` 2 passed(10.4초), `test:e2e:build` 2 passed(7.8초). `shared` 정책 승인 |
| 04 | 기초 UI | stage/04-ui-foundation | 반영 | 229df95 | 2026-11-28 합류 전 실행(229df95, Bun 1.4.4): `check` 81 pass 0 fail, `test:e2e` 41 passed 1 skipped(18.1초), `test:e2e:build` 3 passed(6.4초). 세 엔진은 d31926f에서 123 passed 3 skipped. `components`, `styles`, `lib` 정책 승인. 사람의 UX 확인(UX-10)과 claude.ai 비교(UX-2)는 생략(사람이 정함, 2026-11-28). 직접 확인 1~4번은 결과가 없다 |
| 05 | 기초 API | stage/05-server-foundation | 반영 | 5f284e1 | 2026-11-28 합류 전 실행(5f284e1, Bun 1.4.4): `check` 293 pass 0 fail, `test:e2e` 43 passed 1 skipped(25.3초), `test:e2e:build` 5 passed(8.3초). 05단계의 e2e 파일(`src/app.e2e.ts`)은 bc9a225에서 세 엔진 12 passed 3 skipped. `http`, `lib` 정책 승인(사람이 정함), `domain`은 작성 중(승인은 10단계). 직접 확인 5번(Ctrl+C)은 통과(2026-11-28, 반영 뒤에 받음, [출력](evidence/05-ctrl-c.md)). 검토 프롬프트는 받은 결과가 없다 |
| 06 | 관계형 저장소 | stage/06-rdb | 반영 | 316c881 | 2026-11-28 합류 전 실행(316c881, Bun 1.4.4): `check` 385 pass 0 fail, `test:e2e` 43 passed 1 skipped(21.4초), `test:e2e:build` 5 passed(8.7초). `server/store` 정책은 작성 중(DOC 규칙을 더해 07단계에서 승인). 저장소는 아직 서버에 붙이지 않았다(사람이 정함). 단계의 확인 명령과 검토 프롬프트는 받은 결과가 없다 |
| 07 | 문서 저장소 | stage/07-document-store | 진행 | | |
| 08 | 사용자 | stage/08-users | 대기 | | |
| 09 | 채팅 목록 | stage/09-chat-list | 대기 | | |
| 10 | 대화와 스트리밍 | stage/10-conversation | 대기 | | |
| 11 | 새 채팅과 동기화 | stage/11-new-chat-sync | 대기 | | |
| 12 | 대기열(선택) | stage/12-queue | 대기 | | |
| 13 | 예외 상황 | stage/13-error-states | 대기 | | |
| 14 | 단축키와 접근성 | stage/14-keyboard-a11y | 대기 | | |
| 15 | 결함 찾기 | stage/15-bug-hunt | 대기 | | |
| 16 | 결함 고치기 | fix/<BUG-ID들이나 짧은 이름> | 대기 | | 결함 묶음마다 브랜치 하나 |
| 17 | 마무리 | stage/17-closeout | 대기 | | |

## 나중에 볼 것

단계를 하다 찾은 것 중 그 단계에서 고치지 않은 것이다. 처리하면 이 목록에서 지우고 처리한 곳을 적는다.

| 찾은 단계 | 무엇 | 언제 |
| --------- | ---- | ---- |
| 04 | 다이얼로그나 메뉴가 열려 있을 때 `mod+\`를 실행하지 않는 것(DESIGN 3.4절)은 테스트가 없다. 앱 화면에 아직 다이얼로그도 메뉴도 없다 | 앱 화면에 메뉴가 생기는 단계 |
| 02 | 00단계 문서는 Bun을 winget으로 설치한다고 가정하지만, 이 PC의 Bun은 npm 전역 설치였다. npm 설치는 Node에 기대므로 "Git만 설치된 PC"라는 전제와도 다르다 | 00단계 "막히면"에 더할 것. 블루프린트 문서라 `docs/…` 브랜치에서 따로 고친다 |
| 03 | `response.failed`의 `error.code`가 `ErrorCode` 전체다. 권장안: 서버가 쓰는 코드를 정해 좁힌다 | 10단계에서 웹이 이 코드로 분기하기 전 |
| 03 | e2e 서버 로그에 Vite의 `configLoader: 'native'` 경고가 나온다(확장자 없는 import: `vite.config.ts:3`과 `server`의 상대 import들. 05단계에서 늘었다). 지금은 통과한다 | Vite의 주 버전을 올리기 전 |
| 04 | WebKit에서 Tab이 "New chat" 링크를 지나친다. 실제 Safari는 확인하지 못했다(화면 점검 2번) | 15단계(사람이 정함) |
| 04 | 견본 화면의 "Retry"와 "Try again"의 버튼 너비가 다르다(화면 점검 3번) | 15단계(사람이 정함) |
| 04 | 화면 하나가 렌더 중에 던져도 사이드바가 남는 것(DESIGN 3.3절)은 앱 안의 테스트가 없고 견본 캡처만 있다 | 13단계 |
| 04 | 툴팁이 "기준 요소가 사라지면 닫힌다"(DESIGN 3.5절)는 테스트가 없다. 툴팁이 기준 요소 안에 있어 함께 사라지는 구조다 | 사라질 수 있는 요소에 툴팁을 다는 단계 |
| 04 | claude.ai와의 화면 비교(UX-2). 04단계는 생략했다(사람이 정함, 2026-11-28) | 이후 화면 단계에서 할지는 정하지 않음. 09단계를 시작할 때 정한다(권장) |
| 04 | 토스트가 둘 이상이면 짧은 토스트의 닫기 버튼이 오른쪽 끝에 붙지 않는다(`src/styles/ui.css`의 `.toast`) | 15단계(사람이 정함) |
| 04 | 홈 인사말은 지금 "Good morning" 고정이다(`src/components/home/home-screen.tsx:7`). 시간대별로 할지는 정하지 않았다 | 08단계에서 이름을 붙일 때 정한다 |
| 05 | `server.started` 로그의 SQLite 버전(DESIGN 12장)과 `/api/ready`의 `SELECT 1`(API.md 8장)은 아직 없다. RDB를 서버에 붙이지 않았다. DB를 열고 닫는 것(DESIGN 6.4절)도 같다 | 저장소를 서버에 붙이는 단계. 06단계는 단계 문서의 범위대로 저장소만 만든다(사람이 정함, 2026-11-28) |
| 05 | 형식이 틀린 경로의 id를 404로 답하는 코드는 아직 없다(ADR-020). `validate.ts`의 `isId`만 있다 | 09단계 |
| 05 | 종료할 때 답변을 멈추고 기다리는 것과 `server.stopping` 로그의 진행 중 답변 수(DESIGN 6.4절, 12장)는 아직 없다 | 10단계 |
| 06 | `ChatRepo.allIds()`는 id만 준다. DESIGN 5.5절의 복구는 채팅마다 소유자와 요약(`message_count`, `updated_at`)도 비교한다. 포트에 읽는 메서드가 더 필요하다 | 07단계 |

처리한 것:

- 05, `prompts/05-server-foundation.md`에 Vite의 검사 순서와 Ctrl+C 확인이 없던 것: `docs/step-05-notes` 브랜치(2026-11-28, 사람이 정함). main 해시 6ba901e, 합류 전 실행(6ba901e, Bun 1.4.4): `check` 293 pass 0 fail, `test:e2e` 43 passed 1 skipped(24.4초), `test:e2e:build` 5 passed(9.3초).
- 05, shared 정책 CON-1의 확인 방법이 이미 만든 테스트를 "예정"이라고 하던 것: `stage/05-server-foundation` 브랜치(2026-11-28, 사람이 정함).
- 02, `src`에서 `process`나 `Buffer`를 써도 tsc가 잡지 않던 것: `tsconfig.web.json`을 더해 웹 코드를 node 타입 없이 다시 본다. `stage/04-ui-foundation` 브랜치(2026-11-28, 사람이 정함).
- 02, `check:css`가 색 이름(`white`, `black` 등)을 잡지 않던 것: `fix/css-color-names` 브랜치(2026-11-28).
- 03, DESIGN 4장과 `docs/API.md`가 두 벌이던 것: `docs/api-single-source` 브랜치(2026-11-28). DESIGN 4장은 절 제목과 링크만 남겼다.
- 03, `check:css`가 `hwb()`, `lab()`, `lch()`, `oklab()`, `color()`를 잡지 않던 것: `fix/css-color-functions` 브랜치(2026-11-28).

위 세 브랜치는 2026-11-28에 `fix/css-color-names`(30bb162), `docs/api-single-source`(47da4bc), `fix/css-color-functions`(d0051ee) 순서로 반영했다. 브랜치마다 합류 전 실행이 통과했다. 마지막 실행(d0051ee, Bun 1.4.4): `check` 56 pass 0 fail, `test:e2e` 2 passed(11.3초), `test:e2e:build` 2 passed(10.0초).

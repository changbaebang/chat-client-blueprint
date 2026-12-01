# 단계 상태

진행 방식: 빠른 모드, 가벼운 주기

위의 방식은 10단계부터다(사람이 정함, 2026-11-30). 이 프로젝트는 단계별 프롬프트로 앱이 만들어지는 과정을 보이는 것이 목적이어서 중요도를 낮추고, 데스크톱 기준으로 마무리한다. 09단계의 반영은 기본 방식의 합류 전 실행을 모두 돈다.

14단계까지 반영하고 잠시 멈춘다(사람이 정함, 2026-12-01). 15~17단계는 대기다. 지금 코드의 e2e 전체를 세 엔진에서 돈 실행은 없다(첫 마일스톤은 17단계).

진행 방식은 기본, 빠른 모드, 가벼운 주기 중 사람이 고른다([DESIGN 10.5절](DESIGN.md#105-브랜치와-커밋)). 에이전트는 이 줄을 따른다.

**안정 기준(AGENTS.md 14장):** `main`은 언제든 내보낼 수 있어야 한다. 항목(결정과 이유가 문서에 있다), 반영(합류 전 실행이 통과했다), 마일스톤(세 엔진 전체가 통과했다. 첫 마일스톤은 17단계) 세 단위로 본다. `main`의 이 표에 "진행"은 없다. 명세만 합쳐지고 구현 전인 항목은 "명세"로 둔다.

상태는 대기, 진행, 명세, 반영, 안 함이다.

| 단계 | 이름 | 브랜치 | 상태 | main 해시 | 메모 |
| ---- | ---- | ------ | ---- | --------- | ---- |
| 00 | 환경 준비 | 없음 | 반영 | | 파일을 만들지 않는 단계 |
| 01 | 저장소와 에이전트 규칙 | main | 반영 | d613a8d | 해시는 02단계 브랜치의 첫 커밋에서 채웠다 |
| 02 | 패키지와 도구 | stage/02-packages | 반영 | e9cdc93 | 2026-11-19 합류 전 실행(e9cdc93, Bun 1.4.4): `check` 45 pass 0 fail, `test:e2e` 2 passed(8.1초), `test:e2e:build` 2 passed(7.2초). 알려진 한계: `check:imports`는 JSX 글자 속 작은따옴표나 `/`를 그 줄 끝까지 문자열로 읽는다 |
| 03 | 계약 | stage/03-contracts | 반영 | b9c843f | 2026-11-28 합류 전 실행(b9c843f, Bun 1.4.4): `check` 53 pass 0 fail, `test:e2e` 2 passed(10.4초), `test:e2e:build` 2 passed(7.8초). `shared` 정책 승인 |
| 04 | 기초 UI | stage/04-ui-foundation | 반영 | 229df95 | 2026-11-28 합류 전 실행(229df95, Bun 1.4.4): `check` 81 pass 0 fail, `test:e2e` 41 passed 1 skipped(18.1초), `test:e2e:build` 3 passed(6.4초). 세 엔진은 d31926f에서 123 passed 3 skipped. `components`, `styles`, `lib` 정책 승인. 사람의 UX 확인(UX-10)과 claude.ai 비교(UX-2)는 생략(사람이 정함, 2026-11-28). 직접 확인 1~4번은 결과가 없다 |
| 05 | 기초 API | stage/05-server-foundation | 반영 | 5f284e1 | 2026-11-28 합류 전 실행(5f284e1, Bun 1.4.4): `check` 293 pass 0 fail, `test:e2e` 43 passed 1 skipped(25.3초), `test:e2e:build` 5 passed(8.3초). 05단계의 e2e 파일(`src/app.e2e.ts`)은 bc9a225에서 세 엔진 12 passed 3 skipped. `http`, `lib` 정책 승인(사람이 정함), `domain`은 작성 중(승인은 10단계). 직접 확인 5번(Ctrl+C)은 통과(2026-11-28, 반영 뒤에 받음, [출력](evidence/05-ctrl-c.md)). 검토 프롬프트는 받은 결과가 없다 |
| 06 | 관계형 저장소 | stage/06-rdb | 반영 | 316c881 | 2026-11-28 합류 전 실행(316c881, Bun 1.4.4): `check` 385 pass 0 fail, `test:e2e` 43 passed 1 skipped(21.4초), `test:e2e:build` 5 passed(8.7초). `server/store` 정책은 작성 중(DOC 규칙을 더해 07단계에서 승인). 저장소는 아직 서버에 붙이지 않았다(사람이 정함). 단계의 확인 명령과 검토 프롬프트는 받은 결과가 없다 |
| 07 | 문서 저장소 | stage/07-document-store | 반영 | 39976c4 | 2026-11-28 합류 전 실행(39976c4, Bun 1.4.4): `check` 503 pass 0 fail, `test:e2e` 43 passed 1 skipped(25.9초), `test:e2e:build` 5 passed(8.8초). e2e 뒤 워커 넷의 `data:check`는 어긋남 0(채팅을 만드는 e2e는 아직 없다). `server/store` 정책 승인(사람이 "각각 다 봤고 문제는 확인되지 않았다"며 반영을 지시한 것을 승인으로 해석). 직접 확인 6번 통과(출력은 받지 않음). 검토 프롬프트의 출력은 받지 않았다 |
| 08 | 사용자 | stage/08-users | 반영 | 0a85d95 | 2026-11-29 합류 전 실행(0a85d95, Bun 1.4.4): `check` 609 pass 0 fail, `test:e2e` 89 passed 1 skipped(49.2초), `test:e2e:build` 6 passed(7.8초). 세 엔진 전체는 4e5d781에서 267 passed 3 skipped(2026-11-28, 그 뒤로 앱과 테스트 코드는 같다). `api`, `state` 정책 승인(사람이 정함). 화면 점검은 사람이 확인(2026-11-28). 고칠 것 1~3번은 고치고 4번은 15단계, 5번은 13단계. 직접 확인 7, 8번 통과(출력은 받지 않음). 검토 프롬프트는 구현한 세션이 받아 봤고 독립 검토는 받지 않았다. 그 지적 둘은 반영 뒤 `fix/step-08-review` 브랜치에서 고쳤다(아래 "처리한 것") |
| 09 | 채팅 목록 | stage/09-chat-list | 반영 | 5f72bc6 | 2026-11-30 합류 전 실행(5f72bc6, Bun 1.4.4): `check` 750 pass 0 fail, `test:e2e` 145 passed 1 skipped(1.2분), `test:e2e:build` 6 passed(10.1초). 09의 e2e와 `menu.e2e.ts`는 세 엔진에서 192 passed(1d6abf4와 ef6b983의 코드, 그 뒤로 앱과 테스트 코드는 같다). 화면 점검, claude.ai 비교(UX-2), 사람의 UX 확인(UX-10), 검토 프롬프트는 생략(사람이 정함, 2026-11-30). 직접 확인 10번은 통과, 9번은 확인 못 함(고정, 해제, 삭제, F5를 했는지 받지 않았다). `components` 정책의 알려진 차이 승인(사람이 정함), `server/domain`은 작성 중(승인은 10단계) |
| 10 | 대화와 스트리밍 | stage/10-conversation | 반영 | 44e53e6 | 2026-11-30 합류 전 실행(44e53e6, Bun 1.4.4): `check` 917 pass 0 fail, `test:e2e` 173 passed 1 skipped(1.7분), `test:e2e:build` 7 passed(15.6초). 채팅 화면의 e2e는 세 엔진에서 81 passed(f9e8047), 그 뒤에 고친 `follow.e2e.ts`는 12 passed(98fff81). 그 뒤로 앱과 테스트 코드는 같다. `domain`, `reply` 정책 승인(사람이 정함). 화면 점검, claude.ai 비교(UX-2), 사람의 UX 확인(UX-10), 검토 프롬프트, 검토 지점, 이해 확인은 생략(사람이 정함, 2026-11-30). 사람이 앱을 써 보고 "문제 없이 잘 동작하네"라고 답했다. 직접 확인 11~14번은 항목별로 확인 못 함 |
| 11 | 새 채팅과 동기화 | stage/11-new-chat-sync | 반영 | aa9ee6d | 2026-11-30 합류 전 실행(aa9ee6d, Bun 1.4.4): `check` 918 pass 0 fail, `test:e2e` 188 passed 1 skipped(2.0분), `test:e2e:build` 8 passed(16.7초). 새 e2e는 세 엔진에서 45 passed(5e96901), 그 뒤에 고친 `chat-sync.e2e.ts`는 15 passed(a66b20e). 그 뒤로 앱과 테스트 코드는 같다. 직접 확인 15, 16번 통과(출력은 받지 않음), 17번(실제 Safari)은 확인 못 함. 화면 점검, claude.ai 비교(UX-2), 사람의 UX 확인(UX-10), 검토 프롬프트, 이해 확인, 새 세션 시험은 생략(사람이 정함, 2026-11-30) |
| 12 | 대기열(선택) | stage/12-queue | 대기 | | 나중에 한다. 지금은 건너뛰고 13단계로 간다(사람이 정함, 2026-11-30) |
| 13 | 예외 상황 | stage/13-error-states | 반영 | bed4a65 | 2026-12-01 합류 전 실행(bed4a65, Bun 1.4.4): `check` 952 pass 0 fail, `test:e2e` 212 passed 1 skipped(2.0분), `test:e2e:build` 8 passed(12.7초). `@errors`는 3cef42f에서 세 엔진 183 passed, 그 뒤에 고친 사용자 화면과 `errors.e2e.ts`는 세 엔진 210 passed(b7b0f9e의 코드). 그 뒤로 앱과 테스트 코드는 같다. 직접 확인 18번은 확인 못 함. 화면 점검, claude.ai 비교(UX-2), 사람의 UX 확인(UX-10), 검토 프롬프트, 검토 지점은 생략(해석: 생략할지 정해 달라고 보고한 뒤 반영을 지시받음, 2026-12-01). DESIGN 3.3절에 "해석"으로 넣은 문장은 따로 답을 받지 않았다 |
| 14 | 단축키와 접근성 | stage/14-keyboard-a11y | 반영 | 50e4588 | 2026-12-01 합류 전 실행(50e4588, Bun 1.4.4): `check` 955 pass 0 fail, `test:e2e` 249 passed 1 skipped(2.4분), `test:e2e:build` 8 passed(13.1초). `@a11y`는 f36435a에서 세 엔진 111 passed, 그 뒤에 고친 `screen-contrast.e2e.ts`는 세 엔진 6 passed(95e5d1d의 코드). 그 뒤로 앱과 테스트 코드는 같다. 대비가 모자란 곳은 placeholder 하나였다([측정](evidence/14-contrast.md)). 직접 확인 19~22번은 확인 못 함. 화면 점검(claude.ai 비교 UX-2와 사람의 UX 확인 UX-10 포함)과 검토 프롬프트는 생략(사람이 정함, 2026-12-01). 검토 지점의 결과는 받지 않았다 |
| 15 | 결함 찾기 | stage/15-bug-hunt | 대기 | | |
| 16 | 결함 고치기 | fix/<BUG-ID들이나 짧은 이름> | 대기 | | 결함 묶음마다 브랜치 하나 |
| 17 | 마무리 | stage/17-closeout | 대기 | | |

## 나중에 볼 것

단계를 하다 찾은 것 중 그 단계에서 고치지 않은 것이다. 처리하면 이 목록에서 지우고 처리한 곳을 적는다.

| 찾은 단계 | 무엇 | 언제 |
| --------- | ---- | ---- |
| 02 | 00단계 문서는 Bun을 winget으로 설치한다고 가정하지만, 이 PC의 Bun은 npm 전역 설치였다. npm 설치는 Node에 기대므로 "Git만 설치된 PC"라는 전제와도 다르다 | 00단계 "막히면"에 더할 것. 블루프린트 문서라 `docs/…` 브랜치에서 따로 고친다 |
| 03 | e2e 서버 로그에 Vite의 `configLoader: 'native'` 경고가 나온다(확장자 없는 import: `vite.config.ts:3`과 `server`의 상대 import들. 05단계에서 늘었다). 지금은 통과한다 | Vite의 주 버전을 올리기 전 |
| 04 | WebKit에서 Tab이 "New chat" 링크를 지나친다. 실제 Safari는 확인하지 못했다(화면 점검 2번) | 15단계(사람이 정함) |
| 04 | 견본 화면의 "Retry"와 "Try again"의 버튼 너비가 다르다(화면 점검 3번) | 15단계(사람이 정함) |
| 04 | claude.ai와의 화면 비교(UX-2). 04단계는 생략했고(사람이 정함, 2026-11-28) 08단계는 참고 캡처가 없어 하지 못했다. 09단계에서 하기로 했다가(사람이 정함, 2026-11-29) 생략했다(사람이 정함, 2026-11-30) | 하지 않음 |
| 04 | 토스트가 둘 이상이면 짧은 토스트의 닫기 버튼이 오른쪽 끝에 붙지 않는다(`src/styles/ui.css`의 `.toast`) | 15단계(사람이 정함) |
| 07 | 복구는 자동 제목을 만들지 않는다. 보내기 시작의 요약 쓰기가 실패해도 답변이 끝날 때 제목까지 다시 쓰지만(10단계), 그 사이에 프로세스가 죽으면 제목이 `null`로 남는다 | 15단계 |
| 07 | 개발 서버가 설정 파일 변경으로 다시 뜰 때, 새 서버의 복구가 옛 서버의 진행 중 답변을 닫을 수 있다. 다시 뜨는 순서는 10단계에서도 확인하지 않았다(외부 소스를 봐야 한다) | 15단계 |
| 08 | 견본 화면(`/dev/ui.html`)에 사용자 고르기의 상태가 없다(UX-1, 화면 점검 4번) | 15단계(사람이 정함) |
| 09 | 창 높이 400에서 목록 가운데쯤 행의 메뉴가 잘리는지 재지 않았다([test-plan](test-plan.md)). 09단계의 화면 점검에서 보기로 했으나 점검을 생략했다 | 15단계 |
| 10 | 개발 서버를 Ctrl+C로 끌 때, Vite가 연결을 먼저 끊으면 답변이 `shutdown`이 아니라 `client_closed`로 저장될 수 있다. 종료 경로는 `stop()`과 `SIGINT`를 직접 부르는 테스트로만 봤다 | 15단계(직접 확인 14번은 답변이 없을 때 눌러 확인하지 못했다) |
| 10 | 답변 중에 새로고침했을 때 서버가 저장하기 전에 읽으면, 대기 표시와 사이드바의 답변 중 표시가 남을 수 있다. 다시 읽는 계기가 없다. 코드를 읽어 안 것이고 재현하지 않았다 | 15단계(11단계의 지시에 없어 하지 않았다) |
| 13 | 스트림이 끊긴 직후에 읽은 서버의 답이 아직 `streaming`이면, 곧 `incomplete`로 저장돼도 "The answer failed." 안내가 남는다(`src/state/chat-store.ts`의 `endBadly`). DESIGN 3.3의 "그렇게 확인하지 못했으면"에 해당한다. 코드를 읽어 안 것이고 재현하지 않았다 | 15단계 |
| 13 | 견본 화면(`/dev/ui.html`)에 목록과 토스트의 요청 ID, 모르는 사용자의 안내가 없다(UX-1) | 15단계 |
| 14 | "Jump to latest"에 포커스가 있을 때 휠로 맨 아래까지 내리면 버튼이 사라져 포커스가 `body`로 갈 수 있다(DESIGN 3.5절). 코드를 읽어 안 것이고 재현하지 않았다 | 15단계 |

처리한 것:

- 04, 툴팁이 기준 요소가 사라지면 닫히는 테스트: `stage/14-keyboard-a11y` 브랜치(`src/components/shell/focus-return.e2e.ts`. 401로 앱이 고르기 화면으로 바뀌는 경우를 본다).
- 04, 화면 하나가 렌더 중에 던져도 사이드바가 남는 앱 안의 테스트: `stage/13-error-states` 브랜치(`src/components/shell/errors.e2e.ts`).
- 08, `ApiError`와 오류 안내의 요청 ID: `stage/13-error-states` 브랜치(`src/api/client.ts`, `src/state/problem.ts`).
- 08, 모르는 사용자라 고르기 화면에 온 이유: 문구를 DESIGN 3.3절에 정하고(사람이 정함, 2026-12-01) 보인다. `stage/13-error-states` 브랜치.
- 09, 이름이나 고정을 두 번 바꾸고 둘 다 실패하면 저장된 적 없는 값이 보이던 것: `stage/13-error-states` 브랜치(`src/state/chat-list-rules.ts`의 `createChanges`). 이름은 e2e로 재현했고, 고정은 같은 함수의 모듈 테스트로만 봤다.
- 10, 메시지 읽기에 실패한 채팅에서 보내면 앞의 메시지를 읽지 않던 것: 보낼 때 다시 읽는다. `stage/13-error-states` 브랜치(`src/state/chat-store.ts`).
- 10, 서버가 `incomplete`로 저장해도 답변 실패의 안내가 뜨던 것: `stage/13-error-states` 브랜치(`src/state/chat-store.ts`).
- 09, "첫 페이지를 받는 사이에 만든 채팅이 남는다"(F-LIST-1)의 e2e: `stage/11-new-chat-sync` 브랜치(`src/components/home/new-chat.e2e.ts`).
- 03, `response.failed`의 `error.code`: 서버는 `internal_error`만 보내고 웹은 이 코드로 분기하지 않아 타입은 그대로 둔다. `stage/10-conversation` 브랜치.
- 09, F-LIST-4의 답변 중인 채팅의 표시: `stage/10-conversation` 브랜치(`src/components/shell/chat-row.tsx`).
- 05, 종료할 때 답변을 멈추고 기다리는 것과 `server.stopping`의 진행 중 답변 수: `stage/10-conversation` 브랜치(`server/plugin.ts`).
- 07, `ownerId`가 다른 채팅의 메시지 읽기를 500으로 막기: `stage/10-conversation` 브랜치(`server/domain/messages.ts`).
- 07, 답변의 요약 쓰기가 복구와 같은 `updated_at`(마지막 메시지의 `createdAt`)을 쓰기: `stage/10-conversation` 브랜치(`server/domain/responses.ts`).
- 04, 다이얼로그가 열려 있을 때 `mod+\`를 실행하지 않는 테스트: `stage/09-chat-list` 브랜치(`src/components/shell/chat-delete.e2e.ts`).
- 08, F-USER-3의 앞 사용자 채팅 e2e: `stage/09-chat-list` 브랜치(`src/components/shell/chat-list.e2e.ts`).
- 08, 앱을 쓰는 중에 온 401의 e2e: `stage/09-chat-list` 브랜치(`src/components/shell/chat-menu.e2e.ts`).
- 05, 형식이 틀린 경로의 id를 404로 답하는 코드(ADR-020): `stage/09-chat-list` 브랜치(`server/http/routes/chats.ts`).
- 08, Back 단언이 결함을 잡지 못하던 것: `fix/step-08-review` 브랜치(2026-11-29). `user-gate.tsx`의 주소 바꾸기를 추가로 바꾼 변이에서 옛 테스트는 통과했고(Chromium), 새 테스트는 세 엔진에서 실패했다. 변이는 되돌렸고 `cmp`로 원본과 같다.
- 08, DESIGN 3.1, 3.3, 3.5, 9.9절에서 빠진 "사람이 정함"과 날짜: `fix/step-08-review` 브랜치(2026-11-29). 3.1절의 "Switch user"도 함께 붙였다.
- 위 두 항목의 반영: main 해시 af16b24, 합류 전 실행(af16b24, Bun 1.4.4): `check` 609 pass 0 fail, `test:e2e` 89 passed 1 skipped(41.3초), `test:e2e:build` 6 passed(8.0초). 고친 테스트 파일(`user-gate.e2e.ts`)은 ea9cd7a의 내용으로 세 엔진 51 passed.
- 04, 메뉴가 열려 있을 때 `mod+\`를 실행하지 않는 테스트: `stage/08-users` 브랜치(`src/components/user/user-menu.e2e.ts`).
- 04, 홈 인사말: 시간대와 상관없이 "Good morning, {이름}"으로 고정(사람이 정함, 2026-11-28). `stage/08-users` 브랜치.
- 단계 진행 문서의 정리: `docs/tidy-process-docs` 브랜치(2026-11-28, 사람이 정함). main 해시 c742ae8, 합류 전 실행(c742ae8, Bun 1.4.4): `check` 503 pass 0 fail, `test:e2e` 43 passed 1 skipped(23.5초), `test:e2e:build` 5 passed(10.2초).
- 05, `server.started`의 SQLite 버전, `/api/ready`의 `SELECT 1`, 서버가 DB를 열고 닫는 것: `stage/07-document-store` 브랜치.
- 06, 복구가 읽을 포트 메서드: `ChatRepo.find`를 더함. `stage/07-document-store` 브랜치.
- 05, `prompts/05-server-foundation.md`에 Vite의 검사 순서와 Ctrl+C 확인이 없던 것: `docs/step-05-notes` 브랜치(2026-11-28, 사람이 정함). main 해시 6ba901e, 합류 전 실행(6ba901e, Bun 1.4.4): `check` 293 pass 0 fail, `test:e2e` 43 passed 1 skipped(24.4초), `test:e2e:build` 5 passed(9.3초).
- 05, shared 정책 CON-1의 확인 방법이 이미 만든 테스트를 "예정"이라고 하던 것: `stage/05-server-foundation` 브랜치(2026-11-28, 사람이 정함).
- 02, `src`에서 `process`나 `Buffer`를 써도 tsc가 잡지 않던 것: `tsconfig.web.json`을 더해 웹 코드를 node 타입 없이 다시 본다. `stage/04-ui-foundation` 브랜치(2026-11-28, 사람이 정함).
- 02, `check:css`가 색 이름(`white`, `black` 등)을 잡지 않던 것: `fix/css-color-names` 브랜치(2026-11-28).
- 03, DESIGN 4장과 `docs/API.md`가 두 벌이던 것: `docs/api-single-source` 브랜치(2026-11-28). DESIGN 4장은 절 제목과 링크만 남겼다.
- 03, `check:css`가 `hwb()`, `lab()`, `lch()`, `oklab()`, `color()`를 잡지 않던 것: `fix/css-color-functions` 브랜치(2026-11-28).

위 세 브랜치는 2026-11-28에 `fix/css-color-names`(30bb162), `docs/api-single-source`(47da4bc), `fix/css-color-functions`(d0051ee) 순서로 반영했다. 브랜치마다 합류 전 실행이 통과했다. 마지막 실행(d0051ee, Bun 1.4.4): `check` 56 pass 0 fail, `test:e2e` 2 passed(11.3초), `test:e2e:build` 2 passed(10.0초).

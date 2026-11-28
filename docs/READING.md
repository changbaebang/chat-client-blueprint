# 읽을 곳

사람이 읽고 체크한다. 질문이 나올 핵심 15~20곳을 먼저 읽는다.

| 단계 | 파일:줄 | 무엇을 보나 | 왜 중요한가 | 읽음 | 내 말로 |
| ---- | ------- | ----------- | ----------- | ---- | ------- |
| 02 | `scripts/check-imports.ts:28` | `RULES` 표가 DESIGN 9.2절의 표와 한 줄씩 같은지 | 폴더 의존 방향을 기계가 지키는 유일한 곳이다. 표가 어긋나면 정책이 말로만 남는다 | | |
| 02 | `scripts/check-imports.ts:153` | 문자열, 템플릿, 주석, 정규식 안의 글자를 import로 보지 않는 방법. 숫자 뒤와 `<` 뒤의 `/`는 나눗셈이나 닫는 태그로 읽는다 | 오탐이 나면 검사를 끄고 싶어지고, 미탐이면 검사가 말없이 통과한다. 한계: JSX 글자 속 작은따옴표나 `/`는 그 줄 끝까지만 문자열로 읽힌다(줄 번호와 다음 줄은 맞다) | | |
| 02 | `server/plugin.ts:8` | 개발 서버와 preview 서버에 같은 처리기를 단다 | 웹과 API가 한 프로세스, 한 출처인 이유(ADR-009) | | |
| 02 | `playwright.config.ts:9` | 워커마다 서버와 데이터 폴더를 따로 띄운다 | e2e가 서로의 데이터를 건드리지 않는 구조다(DESIGN 11.4절) | | |
| 03 | `shared/contract.ts:109` | `StreamEvent`: 이벤트 7개를 `type`으로 가르는 유니온 | 서버가 쓰고 웹이 읽는 스트림의 모양이 여기 하나뿐이다(CON-2, CON-4). 10단계의 서버와 웹이 둘 다 이것을 쓴다 | | |
| 03 | `shared/contract.ts:88` | `DuplicateMessageBody`: `messageId`를 `error` 안에 둔 것 | API.md 6절의 본문 모양을 옮긴 것이다(2026-11-28 사람이 정함). 10단계의 서버와 웹이 이 모양에 기댄다 | | |
| 03 | `scripts/contract-docs.test.ts:1` | 문서의 표를 읽어 `shared`와 맞대는 테스트 | CON-1을 리뷰가 아니라 테스트가 지킨다. 문서만 고치거나 코드만 고치면 실패한다 | | |
| 03 | `shared/errors.ts:2`~`:20` | `ERROR_CODES`와 `ErrorCode` | 오류 코드가 문자열 유니온이라 새 코드를 더하면 05단계의 상태 표(`Record<ErrorCode, number>`)가 빈칸을 tsc로 잡는다 | | |
| 04 | `src/components/ui/menu.tsx:33` | 바깥 클릭을 `pointerdown`으로 받고, 닫을 때 연 버튼으로 포커스를 돌려주는 곳(`:35`) | WebKit은 클릭한 버튼에 포커스를 주지 않아 blur에 기대면 메뉴가 닫히지 않는다(DESIGN 7.3절) | | |
| 04 | `src/components/ui/focus.ts:16` | `returnFocus`: 한 프레임 뒤, 사용자가 옮긴 포커스는 두고, 연 곳이 없으면 `h1`로. `:8`은 클릭한 버튼에 포커스를 주는 처리 | 메뉴, 다이얼로그, 토스트가 함께 쓴다. `:8`을 빼면 WebKit에서 다이얼로그 테스트 4개가 실패한다 | | |
| 04 | `src/lib/keys.ts:36` | `event.key`가 라틴 문자가 아니면 `event.code`로 읽고, `:46`에서 `repeat`와 AltGr을 거른다 | 한글 자판에서 단축키가 듣고, 누르고 있어도 한 번만 실행된다 | | |
| 04 | `src/components/ui/dialog.tsx:44` | 누른 곳과 뗀 곳이 모두 배경일 때만 닫는다 | 입력의 글을 끌다 배경에서 놓아도 쓰던 것을 잃지 않는다 | | |
| 04 | `src/components/shell/app-shell.tsx:70` | 끄는 동안에는 CSS 변수만 바꾸고 놓을 때 state와 저장소를 한 번 바꾼다 | 끄는 동안 앱 전체가 다시 그려지지 않는다 | | |
| 02 | `playwright.config.ts:26` | 워커가 `TEST_PARALLEL_INDEX`로 자기 서버를 찾는다 | `--workers`로 바꾸면 서버 수와 어긋나는 이유 | | |
| 05 | `server/app.ts:32` | `handle` 하나에 DESIGN 6.1절의 순서가 보이는지: 요청 ID와 로그, Host와 Origin, 본문, 사용자 자리, 경로, 오류 | 모든 `/api` 요청이 지나는 곳이다. 08단계의 사용자 검사가 `:43`에 들어온다 | | |
| 05 | `server/http/sse.ts:57` | 끊김을 `res`의 `close`와 `writableFinished`로 판단하는 곳. `:49`는 열기 전에 이미 끊긴 경우 | `req`의 `close`를 쓰면 끊은 것을 알 수 없다(HTTP-5). 10단계의 중단이 여기에 기댄다 | | |
| 05 | `server/http/sse.test.ts:162` | 테스트가 `AbortController`로 fetch를 정말 끊고(`:172`) `onClose`가 한 번인지 보는 것 | 끊김을 흉내 내면 위의 줄이 틀려도 통과한다. `req`의 `close`로 바꾼 변이에서 이 테스트가 실패했다 | | |
| 05 | `server/config.ts:27` | `DATA_RESET_ON_START`를 `.e2e-data` 밖에서 거절하는 조건. 경로를 정리한 뒤 폴더 이름 하나가 같은지 본다 | 이 줄이 틀리면 개발 데이터가 지워진다. 부분 문자열 검사로 바꾼 변이에서 테스트 4개가 실패했다 | | |
| 05 | `server/plugin.ts:127` | `use`로 단 처리기를 Vite의 검사보다 앞으로 옮기는 세 줄(ADR-021) | HTTP 테스트는 `createApi`를 직접 붙여서 이 문제를 보지 못했다. 실제 서버의 스모크만 본다 | | |
| 05 | `server/http/guards.ts:37` | 허용하는 Host의 정규식(`:30`)과 Origin의 호스트, 포트 비교 | DNS 재바인딩과 다른 출처의 상태 변경을 막는 곳이다(HTTP-7) | | |
| 05 | `server/http/body.ts:26` | JSON 파서의 오류 문구를 버리는 곳 | 파서의 문구에는 본문이 들어 있어 응답과 로그로 샐 수 있다(HTTP-6) | | |
| 06 | `server/store/rdb/migrations.ts:5` | 첫 마이그레이션의 SQL이 DESIGN 5.2절과 같은지: `STRICT`, 외래 키와 `ON DELETE CASCADE`(`:16`), 부분 인덱스 둘 | 데이터 설계의 원본이다. 같은지는 테스트도 본다. 적용한 마이그레이션은 고치지 않는다(RDB-1) | | |
| 06 | `server/store/rdb/chats.ts:23` | 다음 페이지의 `WHERE`: `pinned_at IS NULL`(부분 인덱스)과 행 값 비교. `:79`~`:84`는 하나 더 받아 다음이 있는지 보는 곳 | OR로 쓰면 인덱스 범위를 못 쓴다(RDB-3). 바꾼 변이에서 실행 계획 테스트가 실패했다 | | |
| 06 | `server/store/rdb/chats.ts:53` | `message_count`를 더하지 않고 받은 값으로 쓰고, 제목은 `COALESCE(title, ?)`로 한 번만 | 요약을 다시 써도 결과가 같아야 복구가 단순하다(DESIGN 5.4절) | | |
| 06 | `server/store/rdb/chats.ts:110` | 고정 수를 세고 쓰는 것을 `immediate` 트랜잭션 하나로 | `BEGIN`만 쓰면 쓰기 잠금 없이 센다(RDB-4). 바꾼 변이에서 잠금 테스트가 실패했다 | | |
| 06 | `server/store/rdb/database.ts:36` | `tx`: 던지면 되돌리고, 약속을 돌려주는 함수는 거절한다 | 비동기 함수는 일이 끝나기 전에 커밋된다 | | |
| 06 | `server/domain/ports.ts:77` | `ChatRepo`의 모든 메서드가 `Promise`를 돌려주고, 남의 채팅에는 `null`이나 `false` | PostgreSQL로 옮겨도 domain이 그대로다(DESIGN 5.8절). 404로 바꾸는 판단은 domain 몫이다 | | |
| 06 | `scripts/reset.ts:29` | 프로젝트 폴더를 담는 경로를 거절하는 곳 | 이 줄이 없으면 `DATA_DIR=.`로 저장소가 지워진다. 없앤 변이에서 테스트 6개가 실패했다 | | |
| 07 | `server/store/docs/atomic-write.ts:21` | 임시 파일을 같은 폴더에(`:24`), `sync`(`:29`) 뒤 이름 바꾸기, 다시 하는 오류 코드 셋(`:11`), 실패하면 임시 파일 지우기(`:36`) | 쓰는 도중에 죽어도 문서가 반쯤 남지 않는 이유다(DOC-2) | | |
| 07 | `server/store/docs/chat-documents.ts:92` | 읽기와 쓰기가 모두 문서 잠금 안인지(`:88`, `:119`, `:130`). 한 연산이 두 문서의 잠금을 잡지 않는지 | 읽기만 밖에 있으면 둘이 같은 옛 문서를 읽고 각자 쓴다(DOC-3). 잠금을 뺀 변이에서 테스트 3개가 실패했다 | | |
| 07 | `server/domain/recovery.ts:38` | 소유자가 다르면 보고만 하고 다른 것도 건드리지 않는 곳 | 누구의 채팅인지는 추측할 수 없다. 이 줄을 뺀 변이에서 테스트 4개가 실패했다 | | |
| 07 | `server/domain/recovery.ts:69` | 고치기 직전에 다시 읽고, 문서를 먼저 쓴 뒤 요약을 쓰는 순서 | 존재는 RDB, 내용은 문서라는 DESIGN 5.4절의 원칙을 그대로 따른다 | | |
| 07 | `server/stores.ts:44` | `app.db`가 없는데 문서가 있으면 DB를 만들지 않고 멈추는 조건(ADR-023) | 이 줄이 없으면 DB만 잃어도 모든 대화가 지워진다 | | |
| 07 | `server/plugin.ts:73` | 처리기를 만들기 전에 복구가 도는 곳. 실패하면 DB를 닫고 서버가 뜨지 않는다 | 어긋난 데이터로 요청을 받지 않는다(DESIGN 6.4절) | | |
| 07 | `server/store/docs/document-schema.ts:45` | 읽고 쓸 때 보는 검사. 오류 문구에 문서의 내용이 없는지 | 깨진 문서의 오류는 로그로 간다(HTTP-6, DOC-6) | | |

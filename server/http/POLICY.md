# server/http 정책

**상태:** 승인

## 범위

맡는 일:

- 라우터, 본문 읽기, 입력 검증, 상태 코드, SSE 쓰기
- 요청 ID, 접근 로그, Host와 Origin 검사, 사용자 판별(`X-User-Id`)

맡지 않는 일:

| 일 | 맡는 곳 |
| -- | ------- |
| 규칙과 순서 | `server/domain` |
| SQL과 파일 | `server/store` |
| 답변 글 | `server/reply` |
| 로그 형식 | `server/lib` |

## 가리키는 다른 정책

- 규칙의 원본은 [DESIGN 9.4절](../../docs/DESIGN.md#94-serverhttp), 요청 하나의 처리 순서는 [6.1절](../../docs/DESIGN.md#61-요청-하나의-흐름), 로그의 필드는 [12장](../../docs/DESIGN.md#12-운영과-관측)이다.
- HTTP 계약은 [docs/API.md](../../docs/API.md), 타입과 오류 코드는 [shared 정책](../../shared/POLICY.md)이다.
- 의존 방향과 경계(EDGE-1, EDGE-2)는 [DESIGN 9.2절](../../docs/DESIGN.md#92-의존-방향)이다.
- 이 정책의 형식은 [DESIGN 9.1절](../../docs/DESIGN.md#91-정책-파일의-형식)이다.

## 규칙

#### HTTP-1. 라우트는 검증, domain 함수 하나, 응답의 셋만 한다 (반드시)

- **규칙:** `validate.ts`의 함수로 입력을 검증하고, domain 함수 하나를 부르고, 결과를 응답으로 낸다. 저장소를 직접 부르지 않는다.
- **이유:** 규칙이 라우트에 흩어지면 테스트할 곳이 둘이 된다.
- **예:** `server/http/routes/users.ts:24`는 `validate.ts`로 읽고 `createUser` 하나를 불러 답한다. `server/http/routes/chats.ts:52`는 `update` 하나를 부른다.
- **확인 방법:** `check:imports`.

#### HTTP-2. HTTP 상태는 `http/errors.ts`의 표 하나가 정한다 (반드시)

- **규칙:** 표는 `Record<ErrorCode, number>`다. 다른 곳에서 오류의 상태를 정하지 않는다.
- **이유:** 같은 오류가 경로마다 다른 상태로 나가지 않게 한다. 코드를 더하면 tsc가 표의 빈칸을 잡는다.
- **예:** `server/http/errors.ts:8`의 `ERROR_STATUS`.
- **확인 방법:** `server/http/errors.test.ts`가 [API.md 7장](../../docs/API.md#7-오류-코드)의 표를 읽어 코드마다 상태를 본다.

#### HTTP-3. 사용자가 필요한 경로는 사용자 검사 뒤에 둔다 (반드시)

- **규칙:** `/api/users/me`와 `/api/chats` 아래 전체가 해당한다. 라우트는 사용자 id만 domain에 넘긴다.
- **이유:** 경로를 더할 때 사용자 검사를 빠뜨리지 않게 한다.
- **예:** `server/http/guards.ts:72`의 `identifyUser`와 `:79`의 `needsUser`, `server/app.ts:71`. 라우트는 `server/http/routes/users.ts:31`.
- **확인 방법:** HTTP 테스트: `X-User-Id` 없이, 또 없는 id로 부르면 그 경로가 모두 401.

#### HTTP-4. SSE는 `http/sse.ts`만 쓴다 (반드시)

- **규칙:** 머리(`text/event-stream`, `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`), 즉시 flush, 15초마다 `: ping`, 끝의 `[DONE]`.
- **이유:** 프록시가 묶거나 끊지 않게 한다.
- **예:** `server/http/sse.ts:26`의 `openSse`. 이것을 쓰는 경로는 아직 없다.
- **확인 방법:** HTTP 테스트.

#### HTTP-5. 연결 끊김은 `res`의 `close`에서 `res.writableFinished === false`로 판단한다 (반드시)

- **규칙:** `req`의 `close`는 쓰지 않는다.
- **이유:** 2026-11-18에 잰 결과, Node 22와 Bun 1.4 모두에서 `req`의 `close`는 본문을 다 읽은 직후, 끊기 전에 온다.
- **예:** `server/http/sse.ts:57`.
- **확인 방법:** HTTP 테스트가 연결을 실제로 끊고, 끝까지 읽은 경우와 가른다.

#### HTTP-6. 로그에 본문과 메시지 내용을 남기지 않는다 (반드시)

- **규칙:** 요청 본문, 메시지 글, 본문을 담은 오류 문구를 로그에 넣지 않는다.
- **이유:** 로그는 개인정보를 담지 않는다(career-radar와 같은 원칙).
- **예:** `server/http/body.ts:26`은 파서의 오류 문구를 버리고, `server/http/guards.ts:21`의 접근 로그는 경로가 아니라 경로 틀을 남긴다.
- **확인 방법:** HTTP 테스트가 로그 출력에서 보낸 글을 찾는다.

#### HTTP-7. Host와 Origin 검사는 모든 `/api` 경로 앞에 둔다 (반드시)

- **규칙:** 검사의 조건은 [API.md 1장](../../docs/API.md#1-공통-규칙)의 "출처 검사"다. 개발 서버와 preview 서버에서도 이 검사가 Vite의 검사보다 먼저다: 처리기를 Vite의 미들웨어 맨 앞에 둔다(ADR-021). 사람이 정함, 2026-11-28.
- **이유:** DNS 재바인딩과 다른 사이트의 요청을 막는다.
- **예:** `server/app.ts:66`, `server/http/guards.ts:42`, `server/plugin.ts:165`.
- **확인 방법:** HTTP 테스트(`server/http/guards.test.ts`). 실제 개발 서버와 preview 서버는 스모크 e2e(`src/app.e2e.ts`).

#### HTTP-8. 응답 본문은 domain이 돌려준 계약 값이다 (기본)

- **규칙:** http에서 모양을 바꾸지 않는다.
- **이유:** 변환이 두 곳이면 하나가 빠진다(DOM-7).
- **예:** `server/http/routes/users.ts:16`.
- **확인 방법:** 리뷰.

#### HTTP-9. 입력 검증은 `validate.ts`의 함수가 한다 (반드시)

- **규칙:** 함수는 계약 타입의 값을 돌려주거나 `fields`가 있는 `invalid_request`를 던진다. 라우트마다 손으로 검증하지 않는다. 경로의 id는 아래 "예외"를 따른다. 글자 수는 [API.md 1장](../../docs/API.md#1-공통-규칙)의 "글자 수"대로 센다.
- **이유:** Zod 없이도 검증과 타입이 한 곳에서 맞물리게 한다.
- **예:** `server/http/validate.ts:19`의 `readString`, `:62`의 `readCreateUserInput`, `:79`의 `readChatListQuery`.
- **확인 방법:** 모듈 테스트: 함수마다 맞는 예와 틀린 예.

## 예외

- **경로의 id(HTTP-9):** 형식이 틀린 경로의 id는 `invalid_request`가 아니라 404다([API.md 1장](../../docs/API.md#1-공통-규칙)과 7장). `validate.ts`는 형식만 판정하는 함수를 함께 두고, 경로를 만드는 쪽이 404의 코드를 던진다. 본문과 쿼리의 id는 HTTP-9 그대로다. 사람이 정함, 2026-11-28.

## 알려진 차이

없음.

## 변경 기록

- 2026-11-28, HTTP-1~HTTP-9, DESIGN 9.4절에서 처음 작성, 3c841fb, 05단계.
- 2026-11-28, HTTP-9, 경로의 id는 404라는 예외와 글자 수를 세는 법을 더함(사람이 정함), 3c841fb, API.md와 HTTP-9가 부딪히는 것을 05단계에서 물음.
- 2026-11-28, HTTP-7, 개발 서버와 preview 서버에서도 먼저라는 문장과 확인 방법을 더함(사람이 정함), 69f2fe1, 개발 서버에서 Vite의 검사가 앞에 있는 것을 봄.
- 2026-11-28, HTTP-1~HTTP-9, 예의 코드 위치를 채움, bc9a225, 05단계.
- 2026-11-28, HTTP-1~HTTP-9, 승인(사람이 정함), 6b67987, 사람의 승인, 05단계.
- 2026-11-28, HTTP-1, HTTP-3, HTTP-6~HTTP-9, 예의 코드 위치를 고침, cb1c80b, 08단계.
- 2026-11-29, HTTP-1, HTTP-3, HTTP-7, HTTP-9, 예의 코드 위치를 고침, be1bd7d, 09단계.
- 2026-11-30, HTTP-3, HTTP-7, 예의 코드 위치를 고침, 4e5963c, 10단계.

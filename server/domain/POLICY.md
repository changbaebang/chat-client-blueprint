# server/domain 정책

**상태:** 승인

## 범위

맡는 일:

- 사용 사례(사용자 만들기, 목록, 이름, 고정, 삭제, 답변), 소유권
- 두 저장소에 걸친 쓰기 순서, 답변 잠금, 복구
- 저장 모양을 계약 모양으로 바꾸기

맡지 않는 일:

| 일 | 맡는 곳 |
| -- | ------- |
| HTTP | `server/http` |
| SQL과 파일 | `server/store` |
| 답변 글 | `server/reply` |

## 가리키는 다른 정책

- 규칙의 원본은 [DESIGN 9.5절](../../docs/DESIGN.md#95-serverdomain), 쓰기 순서는 [5.4절](../../docs/DESIGN.md#54-연산별-쓰기-순서), 어긋났을 때 맞추기는 [5.5절](../../docs/DESIGN.md#55-어긋났을-때-맞추기), 답변의 흐름과 잠금은 [6.2절](../../docs/DESIGN.md#62-답변-하나의-흐름)과 [6.3절](../../docs/DESIGN.md#63-잠금)이다.
- 오류 코드는 [shared 정책](../../shared/POLICY.md), 상태 코드는 [http 정책](../http/POLICY.md)의 HTTP-2다.
- 의존 방향은 [DESIGN 9.2절](../../docs/DESIGN.md#92-의존-방향)이다.
- 이 정책의 형식은 [DESIGN 9.1절](../../docs/DESIGN.md#91-정책-파일의-형식)이다.

## 규칙

#### DOM-1. domain은 `node:http`, `node:sqlite`, `node:fs`를 가져오지 않는다 (반드시)

- **규칙:** 바깥은 `ports.ts`의 인터페이스로 받는다.
- **이유:** 저장소를 바꿔도 규칙이 그대로이게 한다([5.8절](../../docs/DESIGN.md#58-운영으로-옮길-때)). 테스트는 가짜 저장소를 따로 만들지 않고 `:memory:`나 임시 폴더의 진짜 저장소를 쓴다.
- **예:** `server/domain/ports.ts`는 아무것도 가져오지 않고, `server/domain/errors.ts`는 `shared`의 타입만 가져온다.
- **확인 방법:** `check:imports`.

#### DOM-2. 두 저장소에 걸친 쓰기 순서는 domain에서만 정한다 (반드시)

- **규칙:** [DESIGN 5.4절](../../docs/DESIGN.md#54-연산별-쓰기-순서)의 표를 따른다.
- **이유:** 순서가 흩어지면 어긋남을 복구 코드가 다 알 수 없다.
- **예:** `server/domain/chats.ts:93`의 `remove`: 행(`:100`)을 먼저, 문서를 나중에 지운다. 답변은 `server/domain/responses.ts:108`(문서) 다음에 요약을 쓴다.
- **확인 방법:** 리뷰. 모듈 테스트가 저장소 호출 순서를 기록해 본다.

#### DOM-3. 소유권은 domain이 본다 (반드시)

- **규칙:** 남의 채팅은 `chat_not_found`다.
- **이유:** 있는지조차 알려 주지 않는다.
- **예:** `server/domain/chats.ts:16`의 `chatNotFound`, `:59`의 `get`.
- **확인 방법:** HTTP 테스트: 다른 사용자의 채팅은 모든 경로에서 404.

#### DOM-4. 오류는 `DomainError(code)`로 던진다 (반드시)

- **규칙:** `code`는 계약의 오류 코드이고, domain은 HTTP 상태를 모른다.
- **이유:** 상태를 정하는 곳은 HTTP-2 하나다.
- **예:** `server/domain/errors.ts:7`의 `DomainError`. 상태는 `server/http/errors.ts:8`이 정한다.
- **확인 방법:** tsc.

#### DOM-5. 시간과 id는 주입받은 `clock`, `ids`로 만든다 (기본)

- **규칙:** domain에서 `Date.now`, `Math.random`을 직접 부르지 않는다.
- **이유:** 테스트가 시간을 고정하고 순서를 재현한다.
- **예:** `server/domain/ports.ts:5`의 `Clock`, `:13`의 `Ids`. `server/domain/users.ts:22`, `server/domain/chats.ts:56`.
- **확인 방법:** 리뷰(`Date.now`, `Math.random` 검색).

#### DOM-6. 답변 잠금은 `finally`에서 푼다 (반드시)

- **규칙:** 답변 생성기를 기다리는 동안 문서 잠금을 쥐지 않는다([6.3절](../../docs/DESIGN.md#63-잠금)).
- **이유:** 잠금이 남으면 그 채팅은 영원히 409다.
- **예:** `server/domain/responses.ts:236`~`:238`의 `finally`. 보내기를 시작하다 실패하면 `:122`가 푼다.
- **확인 방법:** 모듈 테스트: 생성기가 던져도, 멈춰도, 시간이 넘어도 다음 전송이 된다.

#### DOM-7. 저장 모양을 계약 모양으로 바꾸는 일은 `mappers.ts`가 한다 (기본)

- **규칙:** `reply`, `ownerId`, `version` 같은 내부 필드는 내지 않는다.
- **이유:** 저장 모양이 바뀌어도 API가 흔들리지 않게 한다.
- **예:** `server/domain/mappers.ts:8`의 `toUser`, `:15`의 `toMessage`, `:26`의 `toChatSummary`.
- **확인 방법:** HTTP 테스트가 응답에 계약에 없는 필드가 없는지 본다.

#### DOM-8. 취소, 삭제, 종료는 답변의 `done`을 기다린 다음에 응답한다 (반드시)

- **규칙:** `abort(reason)` 뒤 그 답변의 `done`을 기다린다.
- **이유:** 응답을 받은 클라이언트의 다음 요청이 409를 보지 않게 한다(F-STOP-3).
- **예:** `server/domain/responses.ts:259`의 취소, `server/domain/chats.ts:97`의 삭제.
- **확인 방법:** HTTP 테스트: 취소 응답 직후의 전송이 20번 모두 200.

## 예외

없음.

## 알려진 차이

없음.

## 변경 기록

- 2026-11-28, DOM-1~DOM-8, DESIGN 9.5절에서 처음 작성, 3c841fb, 05단계. 승인은 10단계.
- 2026-11-28, DOM-1, DOM-4, DOM-5, 예의 코드 위치를 채움, bc9a225, 05단계.
- 2026-11-28, DOM-5, DOM-7, 예의 코드 위치를 고침, cb1c80b, 08단계.
- 2026-11-29, DOM-2, DOM-3, DOM-5, DOM-7, 예의 코드 위치를 채움, be1bd7d, 09단계.
- 2026-11-30, DOM-2, DOM-3, DOM-5~DOM-8, 예를 채우고 코드 위치를 고침, 4e5963c, 10단계.
- 2026-11-30, DOM-1~DOM-8, 승인(사람이 정함), 67d505a, 사람의 승인(보고의 권장안에 "권장대로 이어서"라고 답함), 10단계.

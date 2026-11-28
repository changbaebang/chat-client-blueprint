# shared 정책

**상태:** 승인

## 범위

맡는 일:

- HTTP 계약의 타입(`contract.ts`)
- 오류 코드 목록과 오류 본문(`errors.ts`)
- 한도 상수(`limits.ts`)

맡지 않는 일:

| 일 | 맡는 곳 |
| -- | ------- |
| 입력 검증 | 서버의 `server/http/validate.ts` |
| 오류 코드의 HTTP 상태 | 서버의 `server/http/errors.ts` |
| 저장 모양 | `server/store` |
| 화면 문구 | `src/components` |

## 가리키는 다른 정책

- 계약의 본문은 [docs/API.md](../docs/API.md)다. 이 폴더는 그것을 코드로 옮긴다.
- 폴더 사이의 경계(EDGE-1)와 의존 방향은 [AGENTS.md 9장](../AGENTS.md#9-폴더별-정책)과 [DESIGN 9.2절](../docs/DESIGN.md#92-의존-방향)이다.
- 이 정책의 형식은 [DESIGN 9.1절](../docs/DESIGN.md#91-정책-파일의-형식), 규칙의 원본은 [DESIGN 9.3절](../docs/DESIGN.md#93-shared)이다.

## 규칙

#### CON-1. 계약을 바꿀 때는 `docs/API.md`의 표를 먼저 고치고, 같은 커밋에서 `contract.ts`를 맞춘다 (반드시)

- **규칙:** 엔드포인트, 필드, 이벤트, 오류 코드, 한도를 바꾸려면 `docs/API.md`(한도는 DESIGN 3.6절)부터 고친다. 같은 커밋에서 이 폴더의 타입과 상수를 맞춘다.
- **이유:** 사람이 읽는 계약과 코드의 계약이 어긋나지 않게 한다.
- **예:** `shared/contract.ts:2`의 머리 주석.
- **확인 방법:** 자동. `scripts/contract-docs.test.ts`가 API.md의 오류 표와 `ERROR_CODES`, 이벤트 표와 `StreamEvent`, DESIGN 3.6절 표와 `LIMITS`를 맞대고, DESIGN 4장이 사본 없이 절마다 API.md를 가리키는지 본다. `health`, `ready`, 오류 본문, 사용자 응답의 필드 목록은 HTTP 테스트가 계약과 맞댄다. 나머지 응답은 경로가 생기는 단계에서 더한다(예정).

#### CON-2. 계약 타입과 상수는 `shared`에만 있다 (반드시)

- **규칙:** 타입은 `contract.ts`, 오류 코드와 오류 본문은 `errors.ts`, 한도는 `limits.ts`에 둔다. 서버와 웹은 이것을 가져다 쓰고, 같은 모양을 다른 곳에 다시 쓰지 않는다.
- **이유:** 사본이 생기면 하나만 고쳐진다.
- **예:** `shared/contract.ts:109`의 `StreamEvent`, `shared/contract.ts:88`의 `DuplicateMessageBody`, `shared/errors.ts:26`의 `ErrorBody`.
- **확인 방법:** 리뷰.

#### CON-3. `shared`는 아무것도 가져오지 않는다. 타입과 상수뿐이다 (반드시)

- **규칙:** 이 폴더 밖의 모듈(패키지, `node:`, 다른 폴더)을 가져오지 않는다. 같은 폴더 안의 타입 가져오기만 된다. 런타임 코드(함수, 클래스)를 두지 않는다.
- **이유:** 웹과 서버가 함께 가져오는 폴더다. 여기에 런타임 코드가 생기면 두 쪽이 엮인다.
- **예:** `shared/contract.ts:3`의 `import type { ErrorCode } from './errors'`가 이 폴더의 유일한 import다.
- **확인 방법:** `check:imports`.

#### CON-4. 이벤트 이름과 오류 코드는 문자열 리터럴 유니온이다 (기본)

- **규칙:** 이벤트는 `type`으로 가르는 유니온, 오류 코드는 `as const` 배열에서 뽑은 유니온이다. 쓰는 쪽의 `switch`는 `never` 검사로 끝낸다.
- **이유:** 새 이벤트를 더하면 처리하지 않은 곳을 tsc가 찾는다.
- **예:** `shared/contract.ts:109`의 `StreamEvent`(이벤트 7개), `shared/errors.ts:20`의 `ErrorCode`.
- **확인 방법:** tsc.

#### CON-5. 필드를 빼거나 뜻을 바꾸는 변경은 ADR을 남긴다. 더할 때는 선택 필드로 더한다 (반드시)

- **규칙:** 있는 필드를 지우거나 뜻을 바꾸려면 `docs/DECISIONS.md`에 ADR을 쓴다. 새 필드는 선택(`?`)으로 더한다.
- **이유:** 옛 클라이언트가 깨지지 않게 한다.
- **예:** `shared/contract.ts:2`의 머리 주석.
- **확인 방법:** 리뷰.

## 예외

- 테스트 파일(`*.test.ts`)은 `bun:test`를 가져온다. `check:imports`가 허용한다. 문서와 코드를 맞대는 테스트는 `node:fs`가 필요해서 이 폴더 밖(`scripts/contract-docs.test.ts`)에 둔다.

## 알려진 차이

없음.

## 변경 기록

- 2026-11-21, CON-1~CON-5, DESIGN 9.3절에서 처음 작성, 4dc1c75, 03단계.
- 2026-11-21, CON-2, 문장을 "`contract.ts` 한 곳"에서 "`shared`에만"으로 넓힘(DESIGN 9.3절도 함께), 8393b25, 03단계 리뷰에서 오류 본문의 자리와 맞지 않는다는 지적.
- 2026-11-21, CON-1, 확인 방법을 리뷰에서 자동(`scripts/contract-docs.test.ts`)으로 바꿈. 시험: API.md에만 있는 오류 코드, DESIGN에서만 바꾼 한도, 타입에서 빠진 이벤트를 각각 넣으면 실패한다. CON-3은 `react`를 가져오는 임시 파일이 `CON-3`으로 잡히는 것을 봤다, 427acef, 03단계 리뷰.
- 2026-11-28, CON-1~CON-5, 승인(사람이 정함). CON-2의 문장을 "계약 타입과 상수는 `shared`에만 있다"로 확정(오류 본문이 `errors.ts`에 있다). `duplicate_message` 본문의 `messageId`는 `error` 안에 둔다(API.md, DESIGN 4.6절, `contract.ts:88`이 같은 모양). 초안 표를 정리하고 남은 두 항목은 `docs/TASKS.md`의 "나중에 볼 것"으로 옮김. CON-1의 확인 방법에서 HTTP 테스트를 예정으로 고침, b9c843f, 사람의 승인.
- 2026-11-28, CON-1, 확인 방법의 "DESIGN 4장과 API.md의 표를 맞댄다"를 "DESIGN 4장이 절마다 API.md를 가리키는지 본다"로 바꿈. 계약의 원본을 `docs/API.md` 하나로 줄이기로 함(사람이 정함): 두 벌은 한쪽만 바뀔 수 있다, f752b4d, `docs/api-single-source` 브랜치.
- 2026-11-28, CON-1, 확인 방법의 "HTTP 테스트는 예정"을 `health`, `ready`, 오류 본문은 한 것, 나머지는 예정으로 고침(사람이 정함), 6b67987, 05단계가 그 일부를 만듦.
- 2026-11-28, CON-1, 확인 방법에 사용자 응답을 더함(사람이 정함), 이 줄을 넣은 커밋, 08단계가 사용자 응답의 필드 목록 테스트를 만듦.

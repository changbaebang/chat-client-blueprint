# server/reply 정책

**상태:** 작성 중

## 범위

맡는 일:

- `ReplyProvider` 구현(지금은 mock), 시드, 조각 나누기, 테스트 지시어

맡지 않는 일:

| 일 | 맡는 곳 |
| -- | ------- |
| 저장, 잠금, 요약 | `server/domain` |
| 스트림 쓰기 | `server/http` |
| 시드 난수 | `server/lib` |

## 가리키는 다른 정책

- 규칙의 원본은 [DESIGN 9.7절](../../docs/DESIGN.md#97-serverreply), 인터페이스와 답변의 흐름은 [6.2절](../../docs/DESIGN.md#62-답변-하나의-흐름)이다.
- 의존 방향은 [DESIGN 9.2절](../../docs/DESIGN.md#92-의존-방향)이다.
- 이 정책의 형식은 [DESIGN 9.1절](../../docs/DESIGN.md#91-정책-파일의-형식)이다.

## 규칙

#### REPLY-1. 답변 생성은 `ReplyProvider` 인터페이스 하나로만 낸다 (반드시)

- **규칙:** domain은 이 인터페이스만 안다. 답변 기록에 더 남길 값은 `describe`로 낸다(해석).
- **이유:** 실제 모델을 붙여도 domain이 바뀌지 않는다.
- **예:** `server/domain/ports.ts:174`의 타입, `server/reply/mock-provider.ts:39`의 구현.
- **확인 방법:** tsc.

#### REPLY-2. `signal`이 abort되면 다음 조각 전에 멈춘다 (반드시)

- **규칙:** 기다리는 중이면 바로 깬다.
- **이유:** 멈춤이 늦으면 취소 응답도 늦다(DOM-8).
- **예:** `server/reply/mock-provider.ts:57`~`:59`.
- **확인 방법:** 모듈 테스트: abort 뒤 50ms 안에 끝난다.

#### REPLY-3. reply는 저장소와 http를 가져오지 않는다 (반드시)

- **규칙:** `domain`에서는 `ports.ts`만 가져온다.
- **이유:** 생성기는 글만 만든다.
- **예:** `server/reply/mock-provider.ts`는 `domain/ports`의 타입과 `lib/random`만 가져온다.
- **확인 방법:** `check:imports`.

#### REPLY-4. mock은 결정적이다 (기본)

- **규칙:** 시드는 채팅과 메시지 수로 정한다. 같은 채팅, 같은 메시지 수, 같은 입력에 같은 조각을 낸다.
- **이유:** e2e와 HTTP 테스트가 결과를 비교할 수 있다.
- **예:** `server/reply/mock-provider.ts:43`의 시드 기록.
- **확인 방법:** 모듈 테스트.

#### REPLY-5. 테스트 지시어는 mock에만 있고 DESIGN 9.7절의 목록뿐이다 (반드시)

- **규칙:** 지시어는 답변 글에 나오지 않는다.
- **이유:** 테스트용 문이 실제 생성기로 새지 않게 한다.
- **예:** `server/reply/directives.ts:13`, `:15`.
- **확인 방법:** 모듈 테스트.

#### REPLY-6. 조각 간격은 설정 `REPLY_DELAY_SCALE`로 늘이고 줄인다 (기본)

- **규칙:** 기본 1, 0이면 지연 없음. `[[mock:slow]]`의 간격은 곱하지 않는다(해석). HTTP 테스트는 0으로 돈다.
- **이유:** 테스트 시간을 줄이고, 느림이 조건인 테스트는 느림을 지킨다(DESIGN 11.3절).
- **예:** `server/reply/mock-provider.ts:56`.
- **확인 방법:** 모듈 테스트, 설정 테스트.

## 예외

없음.

## 알려진 차이

없음.

## 변경 기록

- 2026-11-30, REPLY-1~REPLY-6, DESIGN 9.7절에서 처음 작성. "(해석)"을 붙인 문장은 에이전트가 적었다, 4e5963c, 10단계.

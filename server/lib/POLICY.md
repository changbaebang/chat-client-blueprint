# server/lib 정책

**상태:** 승인

## 범위

맡는 일:

- 앱 데이터를 모르는 도구: 로그, 시계, id, 뮤텍스, 다시 시도, 시드 난수, 해시

맡지 않는 일:

| 일 | 맡는 곳 |
| -- | ------- |
| 앱 데이터와 규칙 | `server/domain` |
| 저장소가 domain에 주는 인터페이스 | `server/domain/ports.ts` |
| 환경 변수 읽기 | `server/config.ts` |

## 가리키는 다른 정책

- 규칙의 원본은 [DESIGN 9.8절](../../docs/DESIGN.md#98-serverlib), 로그의 형식과 필드는 [12장](../../docs/DESIGN.md#12-운영과-관측)이다.
- 의존 방향과 경계(EDGE-2)는 [DESIGN 9.2절](../../docs/DESIGN.md#92-의존-방향)이다.
- 이 정책의 형식은 [DESIGN 9.1절](../../docs/DESIGN.md#91-정책-파일의-형식)이다.

## 규칙

#### SLIB-1. lib은 `server`의 다른 폴더를 가져오지 않는다 (반드시)

- **규칙:** `server/domain`의 타입도 가져오지 않는다. `ports.ts`의 타입에 맞는지는 조립하는 곳에서 tsc가 본다.
- **이유:** 모두가 가져오는 폴더라 순환이 생긴다.
- **예:** `server/lib`의 파일은 `node:crypto`와 서로만 가져온다. 맞는지는 `server/plugin.ts:99`에서 tsc가 본다.
- **확인 방법:** `check:imports`, tsc.

#### SLIB-2. 서버 코드의 로그는 `lib/log.ts`만 쓴다 (반드시)

- **규칙:** `console.*`는 `scripts/`와 테스트에서만 쓴다.
- **이유:** 로그 형식이 하나여야 모아서 볼 수 있다([12장](../../docs/DESIGN.md#12-운영과-관측)).
- **예:** `server/lib/log.ts:14`의 `createLog`.
- **확인 방법:** `check:imports`.

#### SLIB-3. 시간과 난수가 필요한 함수는 그것을 인자로 받을 수 있다 (기본)

- **규칙:** 기본값은 실제 시계와 난수이고, 테스트는 바꿔 넣는다. 기다리는 함수와 출력하는 곳도 같다.
- **이유:** 테스트가 고정한다.
- **예:** `server/lib/clock.ts:2`, `server/lib/ids.ts:8`, `server/lib/retry.ts:14`, `server/lib/log.ts:15`.
- **확인 방법:** 리뷰.

#### SLIB-4. 한 폴더에서만 쓰는 도구는 그 폴더에 둔다 (기본)

- **규칙:** 둘 이상의 폴더가 쓰거나 [DESIGN 9.8절](../../docs/DESIGN.md#98-serverlib)이 이름을 적은 도구만 lib에 둔다.
- **이유:** lib이 잡동사니가 되지 않게 한다.
- **예:** `server/plugin.ts:34`의 `isWritable`은 서버를 조립하는 곳만 써서 lib에 두지 않는다.
- **확인 방법:** 리뷰.

## 예외

없음.

## 알려진 차이

- 해시는 아직 없다([DESIGN 9.8절](../../docs/DESIGN.md#98-serverlib)의 맡는 일). `random.ts`의 시드는 수이고, 글자로 시드를 만드는 곳이 생기는 단계에서 더한다.

## 변경 기록

- 2026-11-28, SLIB-1~SLIB-4, DESIGN 9.8절에서 처음 작성, 3c841fb, 05단계.
- 2026-11-28, SLIB-1~SLIB-4, 예의 코드 위치를 채움, bc9a225, 05단계.
- 2026-11-28, SLIB-1~SLIB-4, 승인(사람이 정함), 6b67987, 사람의 승인, 05단계.
- 2026-11-30, SLIB, 예의 코드 위치를 고침, 4e5963c, 10단계.

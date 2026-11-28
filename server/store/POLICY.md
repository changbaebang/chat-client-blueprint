# server/store 정책

**상태:** 작성 중

## 어느 데이터가 어디에 있는가

이 정책의 중심은 [DESIGN 5.1절의 표](../../docs/DESIGN.md#51-어디에-무엇을-두는가)다. 사용자와 채팅 목록은 `rdb`, 채팅 내용은 `docs`에 있다. 표와 나누는 기준은 그 절에만 두고 여기에 옮겨 쓰지 않는다. 새 데이터는 코드보다 표에 먼저 더한다(STORE-1).

## 범위

`rdb`와 `docs` 두 하위 폴더를 정책 하나로 다룬다. `docs`의 규칙(DOC-)은 문서 저장소를 만드는 07단계에서 더한다.

맡는 일:

- `rdb`: SQLite 연결, 마이그레이션, 사용자와 채팅 목록의 저장소

맡지 않는 일:

| 일 | 맡는 곳 |
| -- | ------- |
| 쓰기 순서와 소유권의 판단 | `server/domain` |
| 계약 모양으로 바꾸기 | `server/domain`의 `mappers.ts` |
| 두 저장소 맞추기의 판단 | `server/domain`의 `recovery.ts` |
| 저장소의 인터페이스 | `server/domain/ports.ts` |

## 가리키는 다른 정책

- 규칙의 원본은 [DESIGN 9.6절](../../docs/DESIGN.md#96-serverstore), 스키마와 주요 쿼리는 [5.2절](../../docs/DESIGN.md#52-rdb-스키마), 쓰기 순서는 [5.4절](../../docs/DESIGN.md#54-연산별-쓰기-순서), 옮길 때 바뀌는 곳은 [5.8절](../../docs/DESIGN.md#58-운영으로-옮길-때)이다.
- 소유권과 쓰기 순서는 [domain 정책](../domain/POLICY.md)의 DOM-2, DOM-3이다.
- 의존 방향은 [DESIGN 9.2절](../../docs/DESIGN.md#92-의존-방향)이다.
- 이 정책의 형식은 [DESIGN 9.1절](../../docs/DESIGN.md#91-정책-파일의-형식)이다.

## 규칙

#### STORE-1. 어느 데이터가 어느 저장소인지는 DESIGN 5.1절의 표가 정한다 (반드시)

- **규칙:** 새 데이터는 표에 행을 먼저 더한다. 기준 둘에 다 걸리면 멈추고 묻는다.
- **이유:** 나눔의 근거가 한 곳에 있어야 한다.
- **예:** `server/store/rdb/migrations.ts:5`의 표 둘이 DESIGN 5.1절의 `users`와 `chats`다.
- **확인 방법:** 리뷰.

#### STORE-2. `rdb`와 `docs`는 서로 가져오지 않는다 (반드시)

- **규칙:** domain에서는 `ports.ts`만 가져온다.
- **이유:** 두 저장소를 묶는 일은 domain만 한다(DOM-2).
- **예:** `server/store/rdb/chats.ts:4`는 domain에서 `ports.ts`만 가져온다.
- **확인 방법:** `check:imports`.

#### STORE-3. 저장소의 오류는 이름 있는 오류로 바꿔 던진다 (반드시)

- **규칙:** 이름은 [DESIGN 9.6절](../../docs/DESIGN.md#96-serverstore)의 목록이다. domain은 저장소를 가져올 수 없으므로(DOM-1) 오류의 `name`으로 가른다.
- **이유:** domain이 SQLite와 파일 시스템의 오류 코드를 모르게 한다.
- **예:** `server/store/rdb/errors.ts:5`, `server/store/rdb/users.ts:25`, `server/store/rdb/chats.ts:101`.
- **확인 방법:** 모듈 테스트.

#### RDB-1. 스키마는 `migrations.ts`의 순서 있는 목록이고 `user_version`으로 적용한다 (반드시)

- **규칙:** 적용한 마이그레이션은 고치지 않고 새로 더한다.
- **이유:** 이미 만든 DB 파일이 있는 곳에서도 같은 스키마가 된다.
- **예:** `server/store/rdb/migrations.ts:5`의 목록과 `:29`의 `migrate`.
- **확인 방법:** 모듈 테스트(`server/store/rdb/migrations.test.ts`): 빈 DB와 한 버전 전의 DB가 모두 최신이 되고, 첫 마이그레이션이 DESIGN 5.2절의 SQL과 같다.

#### RDB-2. SQL에 값을 이어 붙이지 않는다 (반드시)

- **규칙:** 준비문과 바인딩만 쓴다.
- **이유:** SQL 주입.
- **예:** `server/store/rdb/chats.ts:9`의 `CHAT_SQL`. 예외로 `migrations.ts`는 목록의 순번을 `PRAGMA user_version`에 넣는다(`PRAGMA`는 바인딩을 받지 않는다).
- **확인 방법:** 리뷰(`prepare(`와 `exec(` 안의 템플릿 문자열 검색).

#### RDB-3. 목록은 커서와 행 값 비교로 읽는다 (반드시)

- **규칙:** 조건은 `(updated_at, id) < (?, ?)`의 모양이다. `OFFSET`과 OR 형태를 쓰지 않는다.
- **이유:** 2026-11-18에 잰 결과, 행 값 비교만 인덱스 범위를 쓴다. `OFFSET`은 앞에 항목이 들어오면 밀린다.
- **예:** `server/store/rdb/chats.ts:23`.
- **확인 방법:** 모듈 테스트가 `EXPLAIN QUERY PLAN`을 본다.

#### RDB-4. 여러 문장을 쓰는 연산은 트랜잭션이다 (반드시)

- **규칙:** 읽고 나서 쓰는 연산(고정 수 세기)은 `BEGIN IMMEDIATE`다.
- **이유:** 동시에 고정해 [DESIGN 3.6절](../../docs/DESIGN.md#36-한도)의 `PIN_MAX`를 넘지 않게 한다.
- **예:** `server/store/rdb/chats.ts:105`, `server/store/rdb/database.ts:37`.
- **확인 방법:** 모듈 테스트.

#### RDB-5. 외래 키를 켜고, 연쇄 삭제는 스키마가 맡는다 (반드시)

- **규칙:** 코드로 자식 행을 지우지 않는다.
- **이유:** 지우는 경로가 둘이면 하나가 빠진다.
- **예:** `server/store/rdb/database.ts:24`, `server/store/rdb/migrations.ts:16`.
- **확인 방법:** 모듈 테스트: 사용자를 지우면 그 채팅이 사라진다.

#### RDB-6. 시각은 epoch 밀리초 정수다 (기본)

- **규칙:** 문자열로 바꾸는 일은 domain의 `mappers.ts`가 한다.
- **이유:** 정렬과 비교가 정수로 된다.
- **예:** `server/domain/ports.ts:34`의 `UserRecord`.
- **확인 방법:** 리뷰.

## 예외

없음.

## 알려진 차이

없음.

## 변경 기록

- 2026-11-28, STORE-1~STORE-3, RDB-1~RDB-6, DESIGN 9.6절에서 처음 작성, e9a798e, 06단계.
- 2026-11-28, STORE-1~STORE-3, RDB-1~RDB-6, 예의 코드 위치를 채움, 이 줄을 담은 커밋, 06단계.

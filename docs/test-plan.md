# 테스트 계획

[DESIGN 11장](DESIGN.md#11-테스트)에서 시작한 뼈대다. 규칙은 DESIGN에 두고 여기서는 링크한다. 이 문서에는 잰 시간과 직접 확인 목록을 쌓는다.

## 1. 층

| 층 | 도구 | 대상 | 위치 |
| -- | ---- | ---- | ---- |
| 모듈 | `bun test` | 계약의 검증 함수, domain, store, reply, 검사 스크립트, 웹의 순수 함수 | 대상 옆 `*.test.ts` |
| HTTP | `bun test`와 `fetch` | `createApi`를 포트 0에 띄운 서버. 상태 코드, 사용자 머리, SSE 순서, 끊김, 소유권, 응답의 필드 목록 | `server/http/**/*.test.ts` |
| 브라우저 | Playwright | 사용자 흐름, 포커스, 화면, 엔진 차이 | `src/**/*.e2e.ts` |
| 직접 확인 | 사람 | 실제 한글 입력기, 실제 Safari, 체감 | 이 문서 5장 |

층을 고르는 기준은 [DESIGN 11.1절](DESIGN.md#111-층)이다.

## 2. 작성 규칙

[DESIGN 11.2절](DESIGN.md#112-작성-규칙)을 따른다.

## 3. 실행 시점

| 때 | 명령 |
| -- | ---- |
| 커밋 전 | `bun run typecheck`, `bun run check:imports` |
| 고치는 동안 | `bun run test`, `bun run test:smoke`, 그 e2e 파일 하나 |
| 단계 끝 | `bun run check`, 그 단계의 e2e 파일을 세 엔진에서 |
| 합류 직전 | `bun run check`, `bun run test:e2e`, `bun run test:e2e:build` |
| 마일스톤 전(첫 마일스톤은 17단계) | `bun run test:e2e:all` |
| 화면 점검 | `SCREENS_STAGE=<단계> bun run test:screens` |

시간 예산과 e2e 서버의 구성은 [DESIGN 11.3절](DESIGN.md#113-실행-시점)과 [11.4절](DESIGN.md#114-e2e-서버와-데이터), 결과 읽는 법은 [11.5절](DESIGN.md#115-결과-읽는-법)이다.

## 4. 잰 시간

| 날짜 | 명령 | 엔진 | 워커 | 통과 | 실패 | 건너뜀 | 시간 | PC(코어, 메모리) | 커밋 |
| ---- | ---- | ---- | ---- | ---- | ---- | ------ | ---- | ---------------- | ---- |
| 2026-11-19 | `bun run check`(typecheck, 검사 스크립트, 모듈 테스트 45개) | 없음 | 없음 | 45 | 0 | 0 | 2.1초 | 논리 코어 12, 16 GB | c2cee3c |
| 2026-11-19 | `bun run test:smoke` | Chromium, 개발 서버 | 4 | 2 | 0 | 0 | 6.9초(명령 전체 8.2초) | 논리 코어 12, 16 GB | c2cee3c |
| 2026-11-19 | `bun run test:e2e:build` | Chromium, preview | 4 | 2 | 0 | 0 | 7.4초(빌드 포함 10.2초) | 논리 코어 12, 16 GB | c2cee3c |
| 2026-11-28 | `bun run check`(typecheck, 검사 스크립트, 모듈 테스트 53개) | 없음 | 없음 | 53 | 0 | 0 | 명령 전체 2.3초 | 논리 코어 12, 16 GB | b9c843f |
| 2026-11-28 | `bun run test:e2e` | Chromium, 개발 서버 | 4 | 2 | 0 | 0 | 10.4초(명령 전체 15.8초) | 논리 코어 12, 16 GB | b9c843f |
| 2026-11-28 | `bun run test:e2e:build` | Chromium, preview | 4 | 2 | 0 | 0 | 7.8초(빌드 포함 12.1초) | 논리 코어 12, 16 GB | b9c843f |
| 2026-11-28 | `bun run check`(typecheck, 검사 스크립트, 모듈 테스트 56개) | 없음 | 없음 | 56 | 0 | 0 | 명령 전체 3.5초 | 논리 코어 12, 16 GB | d0051ee |
| 2026-11-28 | `bun run test:e2e` | Chromium, 개발 서버 | 4 | 2 | 0 | 0 | 11.3초(명령 전체 13.3초) | 논리 코어 12, 16 GB | d0051ee |
| 2026-11-28 | `bun run test:e2e:build` | Chromium, preview | 4 | 2 | 0 | 0 | 10.0초(빌드 포함 14.2초) | 논리 코어 12, 16 GB | d0051ee |
| 2026-11-28 | `bun run check`(typecheck, 검사 스크립트, 모듈 테스트 78개) | 없음 | 없음 | 78 | 0 | 0 | 명령 전체 2.6초 | 논리 코어 12, 16 GB | a105206 |
| 2026-11-28 | `bun run test:e2e:all` | Chromium, Firefox, WebKit, 개발 서버 | 4 | 108 | 0 | 0 | 1.2분(명령 전체 74.3초) | 논리 코어 12, 16 GB | a105206 |
| 2026-11-28 | `bun run test:e2e:build` | Chromium, preview | 4 | 2 | 0 | 0 | 6.3초(빌드 포함 8.2초) | 논리 코어 12, 16 GB | a105206 |
| 2026-11-28 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈 테스트 81개) | 없음 | 없음 | 81 | 0 | 0 | 명령 전체 3.8초 | 논리 코어 12, 16 GB | d31926f |
| 2026-11-28 | `bun run test:e2e:all` | Chromium, Firefox, WebKit, 개발 서버 | 4 | 123 | 0 | 3 | 1.4분(명령 전체 87.3초) | 논리 코어 12, 16 GB | d31926f |
| 2026-11-28 | `bun run test:e2e:build` | Chromium, preview | 4 | 3 | 0 | 0 | 6.5초(빌드 포함 9.5초) | 논리 코어 12, 16 GB | d31926f |
| 2026-11-28 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈 테스트 81개) | 없음 | 없음 | 81 | 0 | 0 | 명령 전체 3.7초 | 논리 코어 12, 16 GB | 229df95 |
| 2026-11-28 | `bun run test:e2e` | Chromium, 개발 서버 | 4 | 41 | 0 | 1 | 18.1초(명령 전체 19.2초) | 논리 코어 12, 16 GB | 229df95 |
| 2026-11-28 | `bun run test:e2e:build` | Chromium, preview | 4 | 3 | 0 | 0 | 6.4초(빌드 포함 9.3초) | 논리 코어 12, 16 GB | 229df95 |
| 2026-11-28 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 293개) | 없음 | 없음 | 293 | 0 | 0 | 명령 전체 4.0초 | 논리 코어 12, 16 GB | 69f2fe1 |
| 2026-11-28 | `bun run test:smoke` | Chromium, 개발 서버 | 4 | 4 | 0 | 1 | 10.5초(명령 전체 11.6초) | 논리 코어 12, 16 GB | 69f2fe1 |
| 2026-11-28 | `bun run test:e2e:build` | Chromium, preview | 4 | 5 | 0 | 0 | 7.5초(빌드 포함 11.1초) | 논리 코어 12, 16 GB | 69f2fe1 |
| 2026-11-28 | `bun run test:e2e:all src/app.e2e.ts`(05단계의 e2e 파일) | Chromium, Firefox, WebKit, 개발 서버 | 4 | 12 | 0 | 3 | 26.5초(명령 전체 27.8초) | 논리 코어 12, 16 GB | bc9a225 |
| 2026-11-28 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 293개) | 없음 | 없음 | 293 | 0 | 0 | 명령 전체 5.9초 | 논리 코어 12, 16 GB | 5f284e1 |
| 2026-11-28 | `bun run test:e2e` | Chromium, 개발 서버 | 4 | 43 | 0 | 1 | 25.3초(명령 전체 27.1초) | 논리 코어 12, 16 GB | 5f284e1 |
| 2026-11-28 | `bun run test:e2e:build` | Chromium, preview | 4 | 5 | 0 | 0 | 8.3초(빌드 포함 11.8초) | 논리 코어 12, 16 GB | 5f284e1 |
| 2026-11-28 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 293개) | 없음 | 없음 | 293 | 0 | 0 | 명령 전체 7.1초 | 논리 코어 12, 16 GB | 6ba901e |
| 2026-11-28 | `bun run test:e2e` | Chromium, 개발 서버 | 4 | 43 | 0 | 1 | 24.4초(명령 전체 26.5초) | 논리 코어 12, 16 GB | 6ba901e |
| 2026-11-28 | `bun run test:e2e:build` | Chromium, preview | 4 | 5 | 0 | 0 | 9.3초(빌드 포함 15.0초) | 논리 코어 12, 16 GB | 6ba901e |
| 2026-11-28 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 385개) | 없음 | 없음 | 385 | 0 | 0 | 명령 전체 8.2초 | 논리 코어 12, 16 GB | 9509c44 |
| 2026-11-28 | `bun test server/store/rdb` | 없음 | 없음 | 70 | 0 | 0 | 명령 전체 2.6초 | 논리 코어 12, 16 GB | 9509c44 |
| 2026-11-28 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 385개) | 없음 | 없음 | 385 | 0 | 0 | 명령 전체 5.9초 | 논리 코어 12, 16 GB | 316c881 |
| 2026-11-28 | `bun run test:e2e` | Chromium, 개발 서버 | 4 | 43 | 0 | 1 | 21.4초(명령 전체 22.8초) | 논리 코어 12, 16 GB | 316c881 |
| 2026-11-28 | `bun run test:e2e:build` | Chromium, preview | 4 | 5 | 0 | 0 | 8.7초(빌드 포함 11.7초) | 논리 코어 12, 16 GB | 316c881 |
| 2026-11-28 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 503개) | 없음 | 없음 | 503 | 0 | 0 | 명령 전체 12.5초 | 논리 코어 12, 16 GB | 21904ba |
| 2026-11-28 | `bun test server/store/docs server/domain/recovery` | 없음 | 없음 | 83 | 0 | 0 | 4.8초 | 논리 코어 12, 16 GB | 21904ba |
| 2026-11-28 | `bun run test:smoke`(끝에 teardown의 `data:check` 넷) | Chromium, 개발 서버 | 4 | 4 | 0 | 1 | 9.6초(명령 전체 10.6초) | 논리 코어 12, 16 GB | 21904ba |
| 2026-11-28 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 503개) | 없음 | 없음 | 503 | 0 | 0 | 명령 전체 10.1초 | 논리 코어 12, 16 GB | 39976c4 |
| 2026-11-28 | `bun run test:e2e`(teardown 포함) | Chromium, 개발 서버 | 4 | 43 | 0 | 1 | 25.9초(명령 전체 27.1초) | 논리 코어 12, 16 GB | 39976c4 |
| 2026-11-28 | `bun run test:e2e:build`(teardown 포함) | Chromium, preview | 4 | 5 | 0 | 0 | 8.8초(빌드 포함 11.9초) | 논리 코어 12, 16 GB | 39976c4 |
| 2026-11-28 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 503개) | 없음 | 없음 | 503 | 0 | 0 | 명령 전체 12.3초 | 논리 코어 12, 16 GB | c742ae8 |
| 2026-11-28 | `bun run test:e2e`(teardown 포함) | Chromium, 개발 서버 | 4 | 43 | 0 | 1 | 23.5초(명령 전체 24.5초) | 논리 코어 12, 16 GB | c742ae8 |
| 2026-11-28 | `bun run test:e2e:build`(teardown 포함) | Chromium, preview | 4 | 5 | 0 | 0 | 10.2초(빌드 포함 13.3초) | 논리 코어 12, 16 GB | c742ae8 |
| 2026-11-28 | `bun run test:smoke`(teardown 포함) | Chromium, 개발 서버 | 4 | 4 | 0 | 1 | 15.4초 | 논리 코어 12, 16 GB | cb1c80b의 앱 코드(커밋 전) |
| 2026-11-28 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 584개) | 없음 | 없음 | 584 | 0 | 0 | 명령 전체 24.1초(`bun test`는 20.6초. 같은 날 앞 실행의 `bun test`는 11.0초였고 차이의 원인은 확인하지 않음) | 논리 코어 12, 16 GB | cb1c80b |
| 2026-11-28 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 585개) | 없음 | 없음 | 585 | 0 | 0 | `bun test` 20.1초 | 논리 코어 12, 16 GB | c8f9234 |
| 2026-11-28 | `bun run test:smoke`(teardown 포함) | Chromium, 개발 서버 | 4 | 4 | 0 | 1 | 15.7초 | 논리 코어 12, 16 GB | c8f9234 |
| 2026-11-28 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 609개) | 없음 | 없음 | 609 | 0 | 0 | 명령 전체 19.4초 | 논리 코어 12, 16 GB | c139e23 |
| 2026-11-28 | `bun run test:e2e`(teardown 포함) | Chromium, 개발 서버 | 4 | 80 | 0 | 1 | 37.3초(명령 전체 38.9초) | 논리 코어 12, 16 GB | c139e23 |
| 2026-11-28 | `bun run test:smoke`(teardown 포함) | Chromium, 개발 서버 | 4 | 5 | 0 | 1 | 13.3초(명령 전체 14.6초) | 논리 코어 12, 16 GB | c139e23 |
| 2026-11-28 | `bun run test:e2e:build`(teardown 포함) | Chromium, preview | 4 | 6 | 0 | 0 | 10.8초(빌드 포함 14.2초) | 논리 코어 12, 16 GB | c139e23 |
| 2026-11-28 | `bun run test:e2e:all src/components/user src/components/shell src/app.e2e.ts src/components/ui/menu.e2e.ts` | Chromium, Firefox, WebKit, 개발 서버 | 4 | 168 | 0 | 3 | 3.0분(명령 전체 178.6초) | 논리 코어 12, 16 GB | c139e23 |
| 2026-11-28 | `SCREENS_STAGE=08 bun run test:screens`(teardown 포함) | Chromium, 개발 서버 | 4 | 6 | 0 | 0 | 42.5초 | 논리 코어 12, 16 GB | 8a7bd11(`@screens`에 상태를 더한 작업 트리) |
| 2026-11-28 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 609개) | 없음 | 없음 | 609 | 0 | 0 | 명령 전체 32.4초 | 논리 코어 12, 16 GB | 4e5d781 |
| 2026-11-28 | `bun run test:e2e`(teardown 포함) | Chromium, 개발 서버 | 4 | 89 | 0 | 1 | 49.2초(명령 전체 52.4초) | 논리 코어 12, 16 GB | 4e5d781 |
| 2026-11-28 | `bun run test:smoke`(teardown 포함) | Chromium, 개발 서버 | 4 | 5 | 0 | 1 | 18.5초(명령 전체 21.1초) | 논리 코어 12, 16 GB | 4e5d781 |
| 2026-11-28 | `bun run test:e2e:build`(teardown 포함) | Chromium, preview | 4 | 6 | 0 | 0 | 14.9초(빌드 포함 20.9초) | 논리 코어 12, 16 GB | 4e5d781 |
| 2026-11-28 | `SCREENS_STAGE=08 bun run test:screens`(첫 실행. 1건은 `Unable to capture screenshot` 오류) | Chromium, 개발 서버 | 4 | 5 | 1 | 0 | 47.1초(명령 전체 49.4초) | 논리 코어 12, 16 GB | 4e5d781 |
| 2026-11-28 | `SCREENS_STAGE=08 bun run test:screens`(한 번 다시) | Chromium, 개발 서버 | 4 | 6 | 0 | 0 | 46.1초(명령 전체 48.8초) | 논리 코어 12, 16 GB | 4e5d781 |
| 2026-11-28 | `bun run test:e2e:all`(전체, teardown 포함) | Chromium, Firefox, WebKit, 개발 서버 | 4 | 267 | 0 | 3 | 4.3분(명령 전체 259.7초) | 논리 코어 12, 16 GB | 4e5d781 |
| 2026-11-29 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 609개) | 없음 | 없음 | 609 | 0 | 0 | 명령 전체 22.3초 | 논리 코어 12, 16 GB | 0a85d95 |
| 2026-11-29 | `bun run test:e2e`(teardown 포함) | Chromium, 개발 서버 | 4 | 89 | 0 | 1 | 49.2초(명령 전체 54.4초) | 논리 코어 12, 16 GB | 0a85d95 |
| 2026-11-29 | `bun run test:e2e:build`(teardown 포함) | Chromium, preview | 4 | 6 | 0 | 0 | 7.8초(빌드 포함 13.6초) | 논리 코어 12, 16 GB | 0a85d95 |
| 2026-11-29 | `bun run test:e2e:all src/components/user/user-gate.e2e.ts` | Chromium, Firefox, WebKit, 개발 서버 | 4 | 51 | 0 | 0 | 1.4분 | 논리 코어 12, 16 GB | ea9cd7a의 테스트(커밋 전) |
| 2026-11-29 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 609개) | 없음 | 없음 | 609 | 0 | 0 | 명령 전체 15.9초 | 논리 코어 12, 16 GB | af16b24 |
| 2026-11-29 | `bun run test:e2e`(teardown 포함) | Chromium, 개발 서버 | 4 | 89 | 0 | 1 | 41.3초(명령 전체 42.3초) | 논리 코어 12, 16 GB | af16b24 |
| 2026-11-29 | `bun run test:e2e:build`(teardown 포함) | Chromium, preview | 4 | 6 | 0 | 0 | 8.0초(빌드 포함 10.7초) | 논리 코어 12, 16 GB | af16b24 |
| 2026-11-29 | `bun test server/http/routes/chats.test.ts server/domain` | 없음 | 없음 | 135 | 0 | 0 | 4.5초 | 논리 코어 12, 16 GB | be1bd7d의 코드(커밋 전) |
| 2026-11-29 | `bun run test:smoke`(teardown 포함) | Chromium, 개발 서버 | 4 | 5 | 0 | 1 | 11.9초 | 논리 코어 12, 16 GB | be1bd7d의 코드(커밋 전) |
| 2026-11-29 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 725개) | 없음 | 없음 | 725 | 0 | 0 | 명령 전체 39.3초(`bun test`는 34.2초. 같은 날 앞 실행의 `bun test`는 13.8초와 15.5초였고 차이의 원인은 확인하지 않음) | 논리 코어 12, 16 GB | be1bd7d |
| 2026-11-30 | `bun run test:e2e:all src/components/shell/chat- src/components/ui/menu.e2e.ts`(Firefox에서 삭제 뒤 포커스가 `body`인 결함으로 1건 실패) | Chromium, Firefox, WebKit, 개발 서버 | 4 | 191 | 1 | 0 | 4.0분(명령 전체 246초) | 논리 코어 12, 16 GB | f8fb802와 새로고침을 고친 테스트(커밋 전) |
| 2026-11-30 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 750개) | 없음 | 없음 | 750 | 0 | 0 | 명령 전체 22초 | 논리 코어 12, 16 GB | 1d6abf4와 ef6b983의 코드(커밋 전) |
| 2026-11-30 | `bun run test:e2e:all src/components/shell/chat- src/components/ui/menu.e2e.ts` | Chromium, Firefox, WebKit, 개발 서버 | 4 | 192 | 0 | 0 | 3.5분(명령 전체 209초) | 논리 코어 12, 16 GB | 1d6abf4와 ef6b983의 코드(커밋 전) |
| 2026-11-30 | `bun run test:e2e`(teardown 포함) | Chromium, 개발 서버 | 4 | 145 | 0 | 1 | 1.1분(명령 전체 66초) | 논리 코어 12, 16 GB | 1d6abf4와 ef6b983의 코드(커밋 전) |
| 2026-11-30 | `bun run test:smoke`(teardown 포함) | Chromium, 개발 서버 | 4 | 5 | 0 | 1 | 20.2초(명령 전체 28초) | 논리 코어 12, 16 GB | 1d6abf4와 ef6b983의 코드(커밋 전) |
| 2026-11-30 | `chat-delete.e2e.ts`의 "leaves the screen" 하나를 `--repeat-each=10` | Firefox, 개발 서버 | 4 | 10 | 0 | 0 | 1.0분(명령 전체 61초) | 논리 코어 12, 16 GB | 1d6abf4와 ef6b983의 코드(커밋 전) |
| 2026-11-30 | `bun run check`(합류 전) | 없음 | 없음 | 750 | 0 | 0 | 명령 전체 24초 | 논리 코어 12, 16 GB | 5f72bc6 |
| 2026-11-30 | `bun run test:e2e`(합류 전, teardown 포함) | Chromium, 개발 서버 | 4 | 145 | 0 | 1 | 1.2분(명령 전체 73초) | 논리 코어 12, 16 GB | 5f72bc6 |
| 2026-11-30 | `bun run test:e2e:build`(합류 전, teardown 포함) | Chromium, preview | 4 | 6 | 0 | 0 | 10.1초(빌드 포함 17초) | 논리 코어 12, 16 GB | 5f72bc6 |
| 2026-11-30 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 843개) | 없음 | 없음 | 843 | 0 | 0 | `bun test` 22.1초 | 논리 코어 12, 16 GB | 4e5963c |
| 2026-11-30 | `bun run test:e2e`(teardown 포함) | Chromium, 개발 서버 | 4 | 145 | 0 | 1 | 1.1분(명령 전체 69초) | 논리 코어 12, 16 GB | 4e5963c |
| 2026-11-30 | `bun run test:smoke`(teardown 포함) | Chromium, 개발 서버 | 4 | 5 | 0 | 1 | 12.3초(명령 전체 14초) | 논리 코어 12, 16 GB | 4e5963c |
| 2026-11-30 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 917개) | 없음 | 없음 | 917 | 0 | 0 | 잰 값 없음 | 논리 코어 12, 16 GB | f9e8047 |
| 2026-11-30 | `bun run test:e2e`(teardown 포함) | Chromium, 개발 서버 | 4 | 172 | 0 | 1 | 1.5분(명령 전체 93초) | 논리 코어 12, 16 GB | f9e8047 |
| 2026-11-30 | `bun run test:e2e:all src/components/chat` | Chromium, Firefox, WebKit, 개발 서버 | 4 | 81 | 0 | 0 | 2.5분(명령 전체 152초) | 논리 코어 12, 16 GB | f9e8047 |
| 2026-11-30 | `bun run test:smoke`(teardown 포함) | Chromium, 개발 서버 | 4 | 6 | 0 | 1 | 17.2초(명령 전체 18초) | 논리 코어 12, 16 GB | f9e8047 |
| 2026-11-30 | `bun run test:e2e:all src/components/chat/follow.e2e.ts` | Chromium, Firefox, WebKit, 개발 서버 | 4 | 12 | 0 | 0 | 1.1분 | 논리 코어 12, 16 GB | 98fff81 |
| 2026-11-30 | `bun run check`(합류 전) | 없음 | 없음 | 917 | 0 | 0 | 명령 전체 32초 | 논리 코어 12, 16 GB | 44e53e6 |
| 2026-11-30 | `bun run test:e2e`(합류 전, teardown 포함) | Chromium, 개발 서버 | 4 | 173 | 0 | 1 | 1.7분(명령 전체 104초) | 논리 코어 12, 16 GB | 44e53e6 |
| 2026-11-30 | `bun run test:e2e:build`(합류 전, teardown 포함) | Chromium, preview | 4 | 7 | 0 | 0 | 15.6초(빌드 포함 24초) | 논리 코어 12, 16 GB | 44e53e6 |
| 2026-11-30 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 918개) | 없음 | 없음 | 918 | 0 | 0 | 잰 값 없음 | 논리 코어 12, 16 GB | 5e96901 |
| 2026-11-30 | `bun run test:e2e`(teardown 포함) | Chromium, 개발 서버 | 4 | 188 | 0 | 1 | 1.7분(명령 전체 104초) | 논리 코어 12, 16 GB | 5e96901 |
| 2026-11-30 | `bun run test:e2e:all src/components/home src/components/shell/chat-sync` | Chromium, Firefox, WebKit, 개발 서버 | 4 | 45 | 0 | 0 | 1.6분(명령 전체 98초) | 논리 코어 12, 16 GB | 5e96901 |
| 2026-11-30 | `bun run test:smoke`(teardown 포함) | Chromium, 개발 서버 | 4 | 7 | 0 | 1 | 16.8초(명령 전체 18초) | 논리 코어 12, 16 GB | 5e96901 |
| 2026-11-30 | `bun run test:e2e:all src/components/shell/chat-sync` | Chromium, Firefox, WebKit, 개발 서버 | 4 | 15 | 0 | 0 | 1.0분 | 논리 코어 12, 16 GB | a66b20e |
| 2026-11-30 | `bun run check`(합류 전) | 없음 | 없음 | 918 | 0 | 0 | 명령 전체 31초 | 논리 코어 12, 16 GB | aa9ee6d |
| 2026-11-30 | `bun run test:e2e`(합류 전, teardown 포함) | Chromium, 개발 서버 | 4 | 188 | 0 | 1 | 2.0분(명령 전체 120초) | 논리 코어 12, 16 GB | aa9ee6d |
| 2026-11-30 | `bun run test:e2e:build`(합류 전, teardown 포함) | Chromium, preview | 4 | 8 | 0 | 0 | 16.7초(빌드 포함 23초) | 논리 코어 12, 16 GB | aa9ee6d |
| 2026-12-01 | `bun --bun playwright test --grep @errors` | Chromium, Firefox, WebKit, 개발 서버 | 4 | 183 | 0 | 0 | 4.0분(명령 전체 244초) | 논리 코어 12, 16 GB | 3cef42f |
| 2026-12-01 | `bun run test:e2e`(고르기 화면의 낮은 창 테스트 1건 실패: 이 단계에서 넓힌 안내 자리 때문에 약 0.5px 잘림) | Chromium, 개발 서버 | 4 | 210 | 1 | 1 | 2.2분(명령 전체 132초) | 논리 코어 12, 16 GB | 3cef42f |
| 2026-12-01 | `bun --bun playwright test --grep-invert @screens src/components/user src/components/shell/errors.e2e.ts` | Chromium, Firefox, WebKit, 개발 서버 | 4 | 210 | 0 | 0 | 3.9분 | 논리 코어 12, 16 GB | b7b0f9e의 코드(커밋 전) |
| 2026-12-01 | `bun run check`(typecheck 둘, 검사 스크립트, 모듈과 HTTP 테스트 952개) | 없음 | 없음 | 952 | 0 | 0 | `bun test` 57.3초(같은 날 앞 실행은 28.6초였고 차이의 원인은 확인하지 않음) | 논리 코어 12, 16 GB | b7b0f9e |
| 2026-12-01 | `bun run test:e2e`(teardown 포함) | Chromium, 개발 서버 | 4 | 212 | 0 | 1 | 2.9분 | 논리 코어 12, 16 GB | b7b0f9e |
| 2026-12-01 | `bun run check`(합류 전) | 없음 | 없음 | 952 | 0 | 0 | 명령 전체 28초 | 논리 코어 12, 16 GB | bed4a65 |
| 2026-12-01 | `bun run test:e2e`(합류 전, teardown 포함) | Chromium, 개발 서버 | 4 | 212 | 0 | 1 | 2.0분(명령 전체 123초) | 논리 코어 12, 16 GB | bed4a65 |
| 2026-12-01 | `bun run test:e2e:build`(합류 전, teardown 포함) | Chromium, preview | 4 | 8 | 0 | 0 | 12.7초(빌드 포함 18초) | 논리 코어 12, 16 GB | bed4a65 |
| 2026-12-01 | `bun --bun playwright test --grep @a11y`(구현 전. 새 테스트의 실패를 본 실행. 스켈레톤 2건은 테스트의 경로 지정 잘못) | Chromium, Firefox, WebKit, 개발 서버 | 4 | 63 | 48 | 0 | 4.9분 | 논리 코어 12, 16 GB | 160843d와 새 테스트(커밋 전) |
| 2026-12-01 | `bun --bun playwright test --grep @a11y`(구현 뒤 첫 실행. Firefox 2건은 role로 찾은 행의 `evaluateAll`에서 페이지가 죽음, WebKit 1건은 단축키를 듣기 전에 입력) | Chromium, Firefox, WebKit, 개발 서버 | 4 | 108 | 3 | 0 | 2.9분 | 논리 코어 12, 16 GB | 08b4349의 코드(커밋 전) |
| 2026-12-01 | `bun --bun playwright test --grep @a11y`(teardown 포함) | Chromium, Firefox, WebKit, 개발 서버 | 4 | 111 | 0 | 0 | 2.9분 | 논리 코어 12, 16 GB | f36435a |
| 2026-12-01 | `bun run test:e2e`(teardown 포함) | Chromium, 개발 서버 | 4 | 249 | 0 | 1 | 2.3분 | 논리 코어 12, 16 GB | f36435a |
| 2026-12-01 | `bun --bun playwright test src/components/shell/screen-contrast.e2e.ts`(도움말 상태를 더한 뒤) | Chromium, Firefox, WebKit, 개발 서버 | 4 | 6 | 0 | 0 | 37.0초 | 논리 코어 12, 16 GB | 95e5d1d |
| 2026-12-01 | `bun run check` | 없음 | 없음 | 955 | 0 | 0 | 재지 않음 | 논리 코어 12, 16 GB | 95e5d1d |
| 2026-12-01 | `bun run check`(합류 전) | 없음 | 없음 | 955 | 0 | 0 | 명령 전체 29초 | 논리 코어 12, 16 GB | 50e4588 |
| 2026-12-01 | `bun run test:e2e`(합류 전, teardown 포함) | Chromium, 개발 서버 | 4 | 249 | 0 | 1 | 2.4분(명령 전체 148초) | 논리 코어 12, 16 GB | 50e4588 |
| 2026-12-01 | `bun run test:e2e:build`(합류 전, teardown 포함) | Chromium, preview | 4 | 8 | 0 | 0 | 13.1초(빌드 포함 19초) | 논리 코어 12, 16 GB | 50e4588 |

Bun 1.4.4, Windows 11 Home. 시간은 Playwright의 요약 줄이고, 괄호 안은 명령 전체의 벽시계 시간이다.

### 낮은 창의 행 메뉴(F-LIST-5)

창 1280x400, 채팅 25개에서 메뉴 높이 117px, 목록 영역 높이 244px였다. 맨 위 행과 맨 아래 행의 메뉴가 목록 영역에서 잘리는 길이는 위아래 모두 0px이다(Chromium, Firefox, WebKit, 2026-11-30).

가운데 행은 재지 않았다. 목록 영역(244px)이 메뉴 둘(234px)에 간격과 행 높이를 더한 것보다 낮아서, 가운데쯤의 행은 위와 아래 어느 쪽에도 메뉴가 다 들어가지 않을 것으로 계산된다. 09단계의 화면 점검은 생략했다(사람이 정함, 2026-11-30). 15단계에서 실물로 본다.

### 상태별 화면과 테스트(13단계)

[DESIGN 3.3절](DESIGN.md#33-상태별-화면)의 행마다 어느 테스트가 보는지다. 아래의 e2e에는 `@errors` 태그가 있다(`bun --bun playwright test --grep @errors`). `errors`는 `src/components/shell/errors.e2e.ts`다.

| 상황 | e2e 파일 | 그 밖 |
| ---- | -------- | ----- |
| 목록 첫 페이지를 읽는 중, 목록이 비었다 | `chat-list` | |
| 목록 첫 페이지, 다음 페이지, 고정 목록의 실패 | `chat-list`, `errors`(요청 ID) | |
| 이름 바꾸기, 고정, 삭제의 실패 | `chat-menu`, `chat-rename`, `chat-delete`, `errors`(요청 ID, 두 번 실패) | 모듈 `chat-list-rules` |
| 채팅을 읽는 중 | `chat-rename`, `errors` | |
| 채팅 읽기 실패 | `send`, `chat-rename`(404 포함), `errors` | 모듈 `chats` |
| 전송 전 실패 | `send`, `errors`(다른 탭의 409, 요청 ID) | 모듈 `chats` |
| 답변 실패 | `send`, `errors`(요청 ID) | 모듈 `chats` |
| 새 채팅 만들기 실패 | `new-chat`, `errors` | |
| 답변 중 연결이 끊김 | 없음(DESIGN 11.2절) | 모듈 `api/responses`, `state/chats` |
| 사용자가 멈추거나 화면을 떠나며 끊은 요청 | `stop` | 모듈 `chats` |
| 화면 하나가 렌더 중에 던짐 | `errors` | 모듈 `chats`(다시 읽기) |
| 401 `user_required` | `user-gate`, `chat-menu`, `errors` | |
| 지금 사용자를 읽는 중, 읽기 실패 | `user-gate` | |
| 사용자 목록의 읽는 중, 없음, 실패와 만들기 실패 | `user-picker`, `errors` | |
| 서버가 꺼짐(자동 재시도는 첫 읽기 둘에만) | `chat-list`, `user-gate` | 직접 확인 18번 |

### 단축키와 접근성의 테스트(14단계)

아래의 e2e에는 `@a11y` 태그가 있다(`bun --bun playwright test --grep @a11y`).

| 무엇 | e2e 파일 |
| ---- | -------- |
| 단축키, 반복 입력, 열린 다이얼로그와 메뉴, 도움말과 툴팁의 표기, Mac 표기(플랫폼을 흉내 낸다) | `shell/shortcuts`. 목록 자체는 모듈 `shell/shortcuts` |
| 닫은 뒤의 포커스, 툴팁 | `shell/focus-return` |
| 키보드만으로 사용자 만들기부터 사용자 바꾸기까지 | `shell/keyboard-only` |
| 메시지 영역의 이름과 Tab, `aria-busy`, 알림 한 번 | `chat/reading` |
| 실제 화면의 대비([측정](evidence/14-contrast.md)) | `shell/screen-contrast`. 토큰 쌍은 `ui/contrast` |
| 동작 줄이기 | `shell/screen-motion`. 견본 화면은 `ui/motion` |

## 5. 직접 확인 목록

넣는 조건, 지시하는 법, 결과의 말은 [DESIGN 11.6절](DESIGN.md#116-직접-확인과-화면-캡처)이다. 결과는 통과, 측정으로 갈음, 확인 못 함, 하지 않음 중 하나다.

| 번호 | 단계 | 무엇을 | 절차 | 기대 결과 | 브라우저와 버전 | 날짜 | 결과 |
| ---- | ---- | ------ | ---- | --------- | --------------- | ---- | ---- |
| 1 | 04 | Tab만으로 부품 지나가기 | `bun run dev`를 띄우고 `http://localhost:5173/dev/ui.html`에서 Tab을 끝까지 누른다 | 비활성이 아닌 모든 부품을 지나가고, 포커스가 늘 눈에 보인다 | | | |
| 2 | 04 | 동작 줄이기 | Windows 설정, 접근성, 시각 효과에서 "애니메이션 효과"를 끄고 견본 화면을 본다 | 스피너와 스켈레톤이 멈춘다 | | | |
| 3 | 04 | 어두운 테마 | Windows 설정의 앱 모드를 어둡게 하고 앱과 견본 화면을 본다 | 모든 글자가 읽힌다 | | | |
| 4 | 04 | `Ctrl+\`가 브라우저 단축키와 겹치는지 | 실제 Chrome에서 `http://localhost:5173/`을 열고 영문, 한글 입력 상태에서 각각 `Ctrl+\`를 누른다 | 사이드바만 접히고 펴진다 | | | |
| 5 | 05 | Ctrl+C로 개발 서버 끄기 | PowerShell에서 `bun run dev`를 띄우고 그 창에서 Ctrl+C를 누른다. 묻는 말이 나오면 Y. 다시 `bun run dev`를 띄운다 | `"msg":"server.stopping"` 줄이 한 번 나오고 명령이 끝난다. 두 번째 실행이 5173에서 뜬다 | 해당 없음(터미널) | 2026-11-28 | 통과([출력](evidence/05-ctrl-c.md)) |
| 6 | 07 | Windows 전용 쓰기 테스트(대상 파일을 열어 둔 채 쓴다)가 도는지 | PowerShell에서 `bun test server/store/docs/atomic-write.test.ts`를 돌린다 | `11 pass`, `0 fail`이고 `skip` 줄이 없다 | 해당 없음(터미널) | 2026-11-28 | 통과(사람의 말 "각각 다 봤고 문제는 확인되지 않았다". 출력은 받지 않음) |
| 7 | 08 | 데모 사용자로 흐름 | PowerShell에서 `bun run data:seed` 뒤 `bun run dev`. `http://localhost:5173/`에서 Demo를 고르고, 사이드바 맨 아래 사용자 메뉴의 Switch user를 고르고, 새 이름으로 사용자를 만든다 | 고르면 "Good morning, Demo". Switch user는 고르기 화면. 새 이름은 홈의 인사말과 사용자 메뉴 옆에 보인다 | Chrome(버전은 받지 않음) | 2026-11-28 | 통과(사람의 답. 출력과 화면은 받지 않음) |
| 8 | 08 | 실제 한글 입력기의 Enter | 실제 Chrome의 고르기 화면에서 입력칸에 "김하늘"을 치고, 마지막 글자의 밑줄(조합 중)이 있을 때 Enter를 누른다. 만들어지지 않으면 한 번 더 누른다. Enter를 몇 번 눌렀는지 적는다 | 사용자는 하나만 만들어지고, 인사말의 이름이 친 그대로다(마지막 글자가 겹치거나 빠지지 않는다) | Chrome(버전은 받지 않음) | 2026-11-28 | 통과(사람의 답: 사용자 하나, 이름은 친 그대로, Enter 1번에 만들어짐) |
| 9 | 09 | 데모 사용자의 채팅 목록 | PowerShell에서 서버를 끄고 `bun run data:reset --yes`, `bun run data:seed`, `bun run dev`. Demo를 고르고 끝까지 스크롤한다. 행 메뉴로 고정, 해제, 이름 바꾸기, 삭제를 한 뒤 F5 | 고정 2개와 날짜 그룹이 보이고 45개가 모두 나온다. 바꾼 결과가 F5 뒤에도 남는다 | 받지 않음 | 2026-11-30 | 확인 못 함(사람의 말 "test 는 무리 없었어". 받은 로그에는 목록의 `GET /api/chats` 4건(고정 목록과 세 페이지)과 `PATCH` 1건이 있고 `DELETE`는 없다. 고정, 해제, 삭제, F5를 했는지는 받지 않았다) |
| 10 | 09 | 실제 한글 입력기로 이름 바꾸기 | 행 메뉴의 Rename에서 한글을 치고, 마지막 글자가 조합 중일 때 Enter를 누른다. 저장되지 않으면 한 번 더 누른다 | 글자가 겹치거나 빠지지 않고 한 번 저장된다 | 받지 않음 | 2026-11-30 | 통과(사람의 답 "한번에 이름 잘 바뀌고". 로그에 `PATCH` 1건, 200) |
| 11 | 10 | 실제 한글 입력기로 보내기 | 채팅의 입력창에 "안녕하세요"를 치고 마지막 글자가 조합 중일 때 Enter를 누른다 | 보내지지 않고 마지막 글자가 겹치지 않는다 | 받지 않음 | 2026-11-30 | 확인 못 함(사람의 말 "문제 없이 잘 동작하네". 항목별 결과는 받지 않았다) |
| 12 | 10 | 긴 답의 따라가기 | `[[mock:long]]`을 보내고 위로 스크롤한다 | 따라가기가 멈추고 "Jump to latest"가 보인다 | 받지 않음 | 2026-11-30 | 확인 못 함(받은 로그의 전송 4건은 조각이 31~37개다. 긴 답(300개쯤)은 없다) |
| 13 | 10 | 답변 중에 다른 채팅 | 답변 중에 다른 채팅에 갔다가 돌아온다 | 답이 이어진다 | 받지 않음 | 2026-11-30 | 확인 못 함(항목별 결과는 받지 않았고 로그로는 알 수 없다) |
| 14 | 10 | 답변 중 Ctrl+C | 답변 중에 서버 창에서 Ctrl+C를 누르고 `response.finished`의 `endedBy`를 본다 | `shutdown` | 받지 않음 | 2026-11-30 | 확인 못 함(답변이 없을 때 눌렀다: `server.stopping`의 `answering`이 0) |
| 15 | 11 | 사이드바의 보던 위치 | `bun run dev`에서 사이드바를 중간쯤 스크롤한 채 아래쪽 채팅에서 답을 받는다 | 그 행이 맨 위로 올라갈 때 보던 행들이 화면에서 튀지 않는다 | 받지 않음 | 2026-11-30 | 통과(사람의 답 "직접 확인했는데 문제 없었어". 출력과 화면은 받지 않음) |
| 16 | 11 | 실제 Chrome의 `Ctrl+Shift+O` | 채팅 화면에서 누른다. 영문과 한글 입력 상태 둘 다 | 홈으로 가고 입력창에 포커스가 간다. 북마크 관리자는 열리지 않는다 | 받지 않음 | 2026-11-30 | 통과(사람의 답 "직접 확인했는데 문제 없었어". 출력과 화면은 받지 않음) |
| 17 | 11 | 실제 Safari의 보던 위치 | 15번을 Safari에서 한다 | 15번과 같다 | Safari | 2026-11-30 | 확인 못 함(실제 Safari가 없다. Playwright WebKit의 e2e는 통과) |
| 18 | 13 | 개발 서버를 끈 채 쓰기 | `bun run dev`로 앱을 열고 채팅이 둘 이상 있게 한 뒤 F5. 그 터미널에서 Ctrl+C. 남은 페이지에서 F5 뒤 아직 열지 않은 채팅을 열고, 메시지를 보낸다. 서버를 다시 켠다 | 채팅은 "Couldn't open this chat"과 Try again, 보낸 글은 입력창에 돌아오고 "Couldn't send your message. It is back in the input.". 요청 ID는 없다. 서버를 켠 뒤 Try again(페이지가 스스로 새로고침되면 그렇게 적는다)으로 메시지가 보인다 | 받지 않음 | 2026-12-01 | 확인 못 함(결과를 받지 않은 채 반영을 지시받았다) |
| 19 | 14 | 마우스 없이 쓰기 | `bun run dev` 뒤 실제 Chrome에서 Tab, Shift+Tab, Enter, 방향키, Esc만 쓴다. 사용자 만들기, 홈에서 보내기, Esc로 멈추기, 행 메뉴로 이름 바꾸기와 고정과 삭제, 사용자 메뉴로 사용자 바꾸기 | 모두 할 수 있고 포커스가 늘 눈에 보이며 길을 잃지 않는다. 안 보이거나 잃은 곳은 적는다 | 받지 않음 | 2026-12-01 | 확인 못 함(결과를 받지 않은 채 반영을 지시받았다) |
| 20 | 14 | 내레이터의 답변 알림 | Windows 내레이터(Ctrl+Win+Enter)를 켜고 답변을 하나 받는다. 끝나면 끈다 | 조각마다 읽지 않고, 끝날 때 "Answer finished"가 한 번 읽힌다 | 받지 않음 | 2026-12-01 | 확인 못 함(결과를 받지 않은 채 반영을 지시받았다) |
| 21 | 14 | 실제 Chrome의 `Ctrl+Shift+O`와 `Ctrl+/` | 채팅 화면에서 영문과 한글 입력 상태 둘 다 누른다. 버전은 `chrome://version` 첫 줄의 숫자 | `Ctrl+Shift+O`는 북마크 관리자가 아니라 새 채팅(홈, 입력창 포커스), `Ctrl+/`는 단축키 도움말 | 받지 않음 | 2026-12-01 | 확인 못 함(결과를 받지 않은 채 반영을 지시받았다) |
| 22 | 14 | 실제 Mac의 ⌘ 단축키(Safari의 `⌘/` 포함) | 실제 Mac에서 `⌘\`, `⌘⇧O`, `⌘/` | Windows의 Ctrl과 같고 브라우저 기능과 겹치지 않는다 | Safari | 2026-12-01 | 확인 못 함(실제 Mac이 없다. 플랫폼을 흉내 낸 e2e만 본다) |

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
| 02 | `playwright.config.ts:26` | 워커가 `TEST_PARALLEL_INDEX`로 자기 서버를 찾는다 | `--workers`로 바꾸면 서버 수와 어긋나는 이유 | | |

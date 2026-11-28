# 일반 AI 에이전트 웹앱과의 비교 (UX-2)

비교에는 사람이 직접 찍어 `docs/evidence/ui/reference/`에 넣은 캡처만 쓴다([DESIGN 3.7절](../../DESIGN.md#37-화면-품질)).

## 비교 대상

claude.ai(사람이 정함, 2026-11-28).

## 04단계

**2026-11-28: 04단계의 비교는 생략한다(사람이 정함).** `docs/evidence/ui/reference/`에 캡처가 없다. 비교하게 되면 찍을 자리는 빈 홈, 사이드바, 메뉴, 다이얼로그이고 두 테마다.

| 화면 | 우리 캡처 | 참고 캡처 | 다르게 한 곳 | 이유 |
| ---- | --------- | --------- | ------------ | ---- |
| 빈 홈 | [home-default](04/home-default-light-1280x800.png) | 없음 | 생략 | |
| 사이드바 | [home-collapsed](04/home-collapsed-light-1280x800.png) | 없음 | 생략 | |
| 메뉴 | [parts-menu-open](04/parts-menu-open-light-1280x800.png) | 없음 | 생략 | |
| 다이얼로그 | [parts-confirm-open](04/parts-confirm-open-light-1280x800.png) | 없음 | 생략 | |

## 08단계

`docs/evidence/ui/reference/`에 캡처가 없어 화면을 나란히 보지 못했다. 아래의 "다르게 한 곳"은 설계가 정한 것만 적었고, 참고 화면을 보고 적은 것이 아니다. 비교할 때 찍을 자리는 처음 들어온 화면, 계정 메뉴, 입력 오류이고 두 테마다.

| 화면 | 우리 캡처 | 참고 캡처 | 다르게 한 곳 | 이유 |
| ---- | --------- | --------- | ------------ | ---- |
| 처음 들어온 화면 | [users-list](08/users-list-light-1280x800.png) | 없음 | 로그인 대신 사용자를 고르거나 만든다 | 로그인이 없는 프로토타입이다(ADR-007) |
| 사용자 메뉴 | [home-user-menu-open](08/home-user-menu-open-light-1280x800.png) | 없음 | 항목이 Switch user 하나다 | 로그아웃할 세션이 없다(F-USER-3) |
| 입력 오류 | [users-name-taken](08/users-name-taken-light-1280x800.png) | 없음 | 비교하지 못함 | |

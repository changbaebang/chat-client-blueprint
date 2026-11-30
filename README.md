# chat-client-blueprint

AI 답변을 스트리밍으로 받는 채팅 앱(웹과 API 서버)의 설계 문서와, Git만 설치된 Windows PC에서 이 저장소 안에 그 앱을 끝까지 만드는 단계별 프롬프트다. 앱도 이 저장소에 생긴다. 로그인은 없고 사용자를 고르는 프로토타입이다. 보이려는 것은 RDB와 문서 저장소를 나눠 쓰는 데이터 설계다. DB는 따로 설치하지 않는다. RDB는 Bun에 들어 있는 SQLite(파일 하나), 문서 저장소는 채팅마다 JSON 파일 하나다.

## 읽는 순서

1. [TASKS.md](TASKS.md): 이 작업의 목록, 정해야 할 것, 이 PC에서 잰 사실, 설계에 담은 원칙.
2. [docs/DESIGN.md](docs/DESIGN.md): 전체 스펙, API 계약, 데이터 설계(RDB와 문서 저장소), 폴더 구조, 폴더별 정책, 테스트, 운영, 결정 기록.
3. [prompts/README.md](prompts/README.md): 단계 00~17의 표, 역할, 공통 프롬프트 틀. 단계 파일은 `prompts/00-environment.md`부터다.

## 근거

| 저장소 | 이 작업에 준 것 |
| ------ | --------------- |
| [career-radar](https://github.com/changbaebang/career-radar) | `node:sqlite`와 `user_version` 마이그레이션, 루프백 Host 검사, ADR 형식 |
| [agent-skill-garden](https://github.com/changbaebang/agent-skill-garden) | 변경 권한과 검증 정책, 단계마다 쓰는 스킬 |

## 앱

만드는 중이다. 지금은 화면의 틀, API의 기초(`/api/health`, `/api/ready`), 두 저장소(사용자와 채팅 목록의 SQLite, 채팅마다 JSON 문서 하나)까지 있다. 서버는 시작할 때 저장소를 열고 서로 맞춘다. 사용자를 고르거나 만드는 화면과 API(`/api/users`), 고른 사용자의 홈, 사이드바 맨 아래의 사용자 메뉴가 있다. 채팅 목록 API(`/api/chats`)와 화면이 있다. 사이드바에 고정한 채팅과 날짜별 채팅이 보이고(스크롤로 더 읽는다), 행과 채팅 머리글의 메뉴로 이름 바꾸기, 고정, 삭제를 한다. 메시지를 읽고 답변을 스트림으로 받는 API(`/api/chats/{id}/messages`, `/responses`)와 답을 만들어 내는 mock이 서버에 있다. 채팅 화면에서 메시지를 보내면 답이 조각으로 와서 Markdown으로 그려지고, 멈추기, 맨 아래 따라가기, 채팅마다의 초안이 된다. 홈의 입력창에서 첫 메시지를 보내면 채팅이 생긴다. New chat 버튼과 `Ctrl+Shift+O`(Mac은 ⌘⇧O)는 홈으로 간다. 단계마다의 상태는 [docs/TASKS.md](docs/TASKS.md)에 있다. 소개는 17단계에서 채운다.

### 실행

Bun 1.4 이상이 필요하다. 저장소 폴더의 PowerShell에서:

```powershell
bun install
bun run dev
```

`http://localhost:5173/`을 연다. 처음에는 사용자를 고르거나 만든다. 로그인은 없고, 고른 사용자는 그 브라우저에 남는다. 웹과 API가 같은 서버에서 뜬다. 끄려면 그 창에서 Ctrl+C를 누른다. 부품 견본 화면은 `http://localhost:5173/dev/ui.html`이고 개발 서버에서만 열린다.

빌드한 앱은 `bun run build` 뒤에 `bun run preview`로 띄운다(`http://localhost:4173/`). 브라우저 테스트를 처음 돌리기 전에는 `bunx playwright install chromium firefox webkit`을 한 번 돌린다.

다른 창에서 서버를 확인한다.

```powershell
curl.exe -i http://localhost:5173/api/health
```

### 설정

환경 변수로 준다. 값이 틀리면 서버가 무엇이 틀렸는지 말하고 뜨지 않는다.

| 변수 | 기본 | 뜻 |
| ---- | ---- | -- |
| `DATA_DIR` | `data` | 데이터 폴더. 상대 경로는 저장소 폴더 기준이다 |
| `DATA_RESET_ON_START` | `0` | `1`이면 시작할 때 데이터 폴더를 비운다. `.e2e-data` 안의 폴더에만 쓸 수 있다 |
| `REPLY_DELAY_SCALE` | `1` | 답변 조각 간격의 배수. 0 이상이고 0이면 지연이 없다. 테스트 지시어 `[[mock:slow]]`의 간격은 곱하지 않는다 |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error` |

로그는 표준 출력에 JSON 한 줄씩 나온다([DESIGN 12장](docs/DESIGN.md#12-운영과-관측)).

### 데이터

데이터 폴더에는 `app.db`(사용자, 채팅 목록)와 `chats/`(채팅마다 문서 하나)가 있다. 서버는 시작할 때 둘을 맞추고(`recovery.fixed` 로그), 사람이 봐야 하는 것은 `recovery.unfixed`로 남긴다. `app.db`가 없는데 문서가 있으면 아무것도 바꾸지 않고 뜨지 않는다. DB를 되살리거나 데이터를 지운다.

두 저장소가 맞는지는 따로 볼 수 있다. `--fix`는 서버를 끈 뒤에 돌린다.

```powershell
bun run data:check
bun run data:check --fix
```

데모 사용자 Demo를 만들고, Demo에게 채팅이 하나도 없으면 날짜 그룹에 걸친 채팅 45개(2개는 고정)를 만들고 그중 몇 개에 메시지를 넣는다. 있는 것은 건너뛴다.

```powershell
bun run data:seed
```

### 데이터 지우기

서버를 끈 뒤에 돌린다. 첫 명령은 지울 폴더만 보이고, 둘째가 지운다. 프로젝트 폴더를 담는 경로는 지우지 않는다.

```powershell
bun run data:reset
bun run data:reset --yes
```

### 명령

[DESIGN 2.2절](docs/DESIGN.md#22-의존성과-스크립트)의 표다. `bun run <스크립트>`로 돌린다.

| 스크립트 | 하는 일 |
| -------- | ------- |
| `dev` | 웹과 API를 함께 띄운다(5173) |
| `build` | 타입을 검사하고 `dist/`로 빌드한다 |
| `preview` | 빌드한 웹과 API를 함께 띄운다(4173) |
| `typecheck` | 타입 검사 |
| `check:imports` | 폴더 의존 방향, Bun 전용 API, 서버의 `console` 검사 |
| `check:css` | 색 리터럴, 테마 밖 사용, `!important`, 멈추지 않는 애니메이션 검사 |
| `test` | 모듈 테스트와 HTTP 테스트 |
| `test:e2e` | 브라우저 테스트 전체(Chromium, 개발 서버) |
| `test:e2e:all` | 브라우저 테스트 전체(세 엔진) |
| `test:smoke` | `@smoke` 브라우저 테스트(Chromium) |
| `test:screens` | 화면 캡처 |
| `test:e2e:build` | 빌드하고 빌드한 앱에서 스모크 |
| `test:report` | 브라우저 테스트의 보고서 열기 |
| `data:reset` | 데이터 폴더(`DATA_DIR`) 지우기. `--yes`가 없으면 지울 경로만 보인다 |
| `data:check` | 두 저장소의 어긋남 검사. 어긋남이 있으면 종료 코드 1. `--fix`면 고친다. `--data-dir <폴더>`로 다른 폴더를 본다 |
| `data:seed` | 데모 데이터: 사용자 Demo와 채팅 45개(메시지는 예정) |
| `clean` | 빌드 산출물, 테스트 결과, e2e 데이터 지우기 |
| `check` | `typecheck`, `check:imports`, `check:css`, `test`를 차례로 |

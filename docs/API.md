# API 계약

HTTP 계약의 원본이다. [DESIGN 4장](DESIGN.md#4-api-계약)은 이 문서를 가리킨다. `shared/contract.ts`, `shared/errors.ts`, `shared/limits.ts`가 이 문서를 코드로 옮긴다. 둘이 다르면 이 문서의 표를 먼저 고치고 같은 커밋에서 코드를 맞춘다([CON-1](DESIGN.md#93-shared)). 필드를 빼거나 뜻을 바꾸는 변경은 ADR을 남기고, 더할 때는 선택 필드로 더한다(CON-5).

## 1. 공통 규칙

- **주소:** 모든 API는 `/api` 아래다. API는 Vite 플러그인으로 개발 서버(`bun run dev`, 5173)와 preview 서버(`bun run preview`)에 붙는다. 웹과 API는 늘 같은 출처다.
- **본문:** JSON이고 필드는 camelCase다. 본문이 있는 요청은 `Content-Type: application/json`이어야 하고, 아니면 415다. 본문은 64KB까지다.
- **시간:** ISO 8601 UTC, 밀리초까지, `Z`로 끝난다. 예: `2026-11-18T09:14:03.512Z`.
- **ID:** 접두사와 소문자 base32 20자다. `usr_`, `cht_`, `msg_`, `rsp_`. 형식은 `^(usr|cht|msg|rsp)_[a-z2-7]{20}$`이고 서버는 이 형식이 아닌 경로 값을 404로 거절한다. 문서 저장소의 파일 이름이 이 값이기 때문이다(DOC-1).
- **사용자:** 로그인은 없다(ADR-007). 클라이언트가 고른 사용자의 id를 요청 머리 `X-User-Id`로 보내고, 서버는 RDB에서 그 사용자를 찾는다. 없거나 모르는 id면 사용자가 필요한 경로가 401 `user_required`로 답한다. 다른 사이트의 페이지는 이 머리를 붙이려면 CORS 사전 요청이 필요하고, 서버가 허락하지 않는다.
- **출처 검사:** 서버는 `Host`가 `localhost`, `127.0.0.1`, `[::1]`이 아니면 403이다(DNS 재바인딩 방어, career-radar ADR-0008). 상태를 바꾸는 요청(POST, PATCH, DELETE)에 `Origin`이 있으면 그 호스트와 포트가 요청의 `Host`와 같아야 하고, 아니면 403이다. 웹과 API가 같은 출처라 따로 설정할 값이 없다.
- **요청 ID:** 모든 응답에 `X-Request-Id`가 있다. 서버 로그의 `reqId`와 같다.
- **글자 수:** 길이 제한의 "자"는 UTF-16 코드 단위다(JavaScript의 `length`, HTML의 `maxlength`와 같다). 대부분의 이모지는 2자 이상으로 센다(ADR-019).
- **오류 본문:**

  ```json
  { "error": { "code": "chat_not_found", "message": "No chat with this id" } }
  ```

  검증 실패는 `fields`를 더한다: `{ "error": { "code": "invalid_request", "message": "…", "fields": [{ "path": "title", "message": "Too long" }] } }`.

## 2. 타입

```ts
type Timestamp = string // ISO 8601 UTC

type User = {
  id: string
  displayName: string
  createdAt: Timestamp
}

type ChatSummary = {
  id: string
  title: string | null        // 첫 메시지가 제목을 줄 때까지 null
  createdAt: Timestamp
  updatedAt: Timestamp        // 마지막 활동. 목록이 이 순서다
  messageCount: number
  pinnedAt: Timestamp | null  // null이면 고정이 아니다
  answering: boolean          // 지금 답변이 스트리밍 중이다
}

type Message = {
  id: string
  chatId: string
  role: 'user' | 'assistant'
  content: string             // Markdown
  status: 'streaming' | 'completed' | 'incomplete' | 'failed'
  createdAt: Timestamp
  clientMessageId: string | null  // 사용자 메시지에만 있다
}

type ChatPage = { chats: ChatSummary[]; nextCursor: string | null }
```

- 사용자 메시지의 `status`는 항상 `completed`다.
- `streaming`은 서버가 답변을 만드는 중이라는 뜻이다. 그 순간의 `content`는 비어 있을 수 있다(서버는 끝날 때 한 번 쓴다, [DESIGN 5.4절](DESIGN.md#54-연산별-쓰기-순서)).
- `answering`은 서버 프로세스의 메모리에서 온다. 저장되지 않는다.

## 3. 사용자

| 요청 | 본문 | 성공 | 실패 |
| ---- | ---- | ---- | ---- |
| `GET /api/users` | 없음 | 200 `{ users: User[] }`, 만든 순 | 없음 |
| `POST /api/users` | `{ displayName }` | 201 `{ user }` | 400 `invalid_request`, 409 `name_taken` |
| `GET /api/users/me` | 없음(`X-User-Id` 머리) | 200 `{ user }` | 401 `user_required` |

이름은 앞뒤 공백을 지우고 저장하고, 1~40자다(DESIGN 3.6절의 `DISPLAY_NAME_MAX`). 같은 이름인지는 DB의 고유 제약이 본다(DESIGN 5.2절의 `COLLATE NOCASE`). 대소문자를 가리지 않는 것은 영문 A~Z뿐이다. `Kim`과 `kIM`은 같은 이름이고, `Élodie`와 `élodie`는 다른 이름이다(ADR-022). 앞의 둘은 사용자 없이 부를 수 있다. 프로토타입이라 사용자 목록을 누구에게나 보인다(DESIGN 13장).

## 4. 채팅

아래는 모두 사용자가 필요하다. `X-User-Id`가 없거나 모르는 id면 401 `user_required`다. 남의 채팅은 없는 채팅과 같이 404 `chat_not_found`다. 있는지조차 알려 주지 않는다.

| 요청 | 본문, 쿼리 | 성공 | 실패 |
| ---- | ---------- | ---- | ---- |
| `GET /api/chats` | `limit`(1~50, 기본 20), `cursor` | 200 `ChatPage`. 고정하지 않은 채팅만, `updatedAt` 내림차순, 같으면 `id` 내림차순 | 400 |
| `GET /api/chats?pinned=true` | 없음 | 200 `ChatPage`. 고정한 채팅만, `pinnedAt` 내림차순, 최대 20개, `nextCursor`는 항상 `null` | 없음 |
| `POST /api/chats` | `{ title? }` | 201 `ChatSummary` | 400 |
| `GET /api/chats/:id` | 없음 | 200 `ChatSummary` | 404 |
| `PATCH /api/chats/:id` | `{ title?, pinned? }`, 하나는 있어야 한다 | 200 `ChatSummary` | 400, 404, 409 `too_many_pins` |
| `DELETE /api/chats/:id` | 없음 | 204. 진행 중인 답변을 먼저 멈춘다 | 404 |

- **커서:** `{ "u": updatedAt 밀리초, "i": id }`를 JSON으로 만들어 base64url로 바꾼 값이다. 클라이언트는 속을 읽지 않는다. 깨진 커서는 400이다.
- **쿼리:** `pinned`는 `true`만 받고 다른 값은 400이다. `pinned=true`이면 다른 쿼리는 보지 않는다(사람이 정함, 2026-11-29).
- **본문:** `POST`의 본문은 없어도 된다. `PATCH`가 실패하면 `title`과 `pinned` 어느 것도 바뀌지 않는다(사람이 정함, 2026-11-29).
- **제목:** 앞뒤 공백을 지우고 겹친 공백을 하나로 바꾼 뒤 1~120자여야 한다. 이름 변경은 `updatedAt`을 바꾸지 않는다.
- **자동 제목:** 제목이 `null`인 채팅에 첫 메시지가 오면 서버가 그 글의 앞 60자(공백 정리)로 제목을 정한다. 한 번뿐이다. 그 뒤로 서버는 제목을 바꾸지 않는다.
- **고정:** `pinned: true`이면 서버가 받은 순간의 시각을 `pinnedAt`으로 정한다. 이미 고정이면 그대로 둔다. `false`이면 `null`이다. 클라이언트는 시각을 보내지 않는다. 기기마다 시계가 다르다. 고정은 `updatedAt`을 바꾸지 않는다.
- **겹침:** 기본 목록과 고정 목록은 겹치지 않는다. 고정을 바꾸면 클라이언트가 그 채팅을 한 목록에서 다른 목록으로 옮긴다.

## 5. 메시지

| 요청 | 성공 | 실패 |
| ---- | ---- | ---- |
| `GET /api/chats/:id/messages` | 200 `{ messages: Message[] }`, 오래된 것부터 | 404 |

메시지가 한 번도 없었던 채팅(문서가 아직 없음)은 빈 배열이다.

## 6. 답변 스트림

### `POST /api/chats/:id/responses`

메시지를 보내고 답변을 [server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html)로 받는다.

```json
{ "input": "Plan a three-day trip to Jeju", "clientMessageId": "9b1f6c1e-3c2a-4a8e-a1f0-5d6c2b7e8f90" }
```

- `input`: 앞뒤 공백을 지운 뒤 1~8,000자.
- `clientMessageId`: 클라이언트가 만든 값(`crypto.randomUUID()`), `^[A-Za-z0-9_-]{8,64}$`. 같은 채팅에서 같은 값은 한 번만 받는다.

스트림을 열기 전의 실패는 보통의 JSON 오류다.

| 상태 | code | 때 |
| ---- | ---- | -- |
| 400 | `invalid_request` | 본문이 틀렸다 |
| 404 | `chat_not_found` | 채팅이 없다 |
| 409 | `response_in_progress` | 이 채팅이 이미 답변 중이다 |
| 409 | `duplicate_message` | 이 `clientMessageId`를 이미 받았다. 본문은 `{ error: { code, message, messageId } }`이고, `messageId`가 이미 저장된 그 메시지다 |
| 413 | `chat_too_long` | 메시지가 400개다 |

스트림은 `text/event-stream`이다. 이벤트마다 `event:` 줄이 이벤트 이름이고, `data:` 줄이 `type`이 같은 JSON이다. 끝은 `data: [DONE]`이다. 15초마다 주석 줄 `: ping`을 보낸다.

| 이벤트 | data | 뜻 |
| ------ | ---- | -- |
| `response.created` | `response: { id, chatId, status: 'in_progress' }` | 답변을 시작했다. `response.id`가 취소에 쓰는 값이다 |
| `message.created` | `message: Message` | 저장된 사용자 메시지 |
| `chat.updated` | `chat: ChatSummary` | 요약이 바뀌었다(`updatedAt`, `messageCount`, 첫 메시지면 `title`). 여러 번 온다 |
| `response.output_text.delta` | `messageId`, `delta` | 답변 글의 다음 조각. 순서대로 붙인다 |
| `response.output_text.done` | `message: Message` | 저장된 답변. `completed`이거나, 취소로 멈췄으면 `incomplete` |
| `response.completed` | `response: { id, chatId, status: 'completed' \| 'incomplete' }` | 끝 |
| `response.failed` | `response: { id, chatId, status: 'failed' }`, `error: { code, message }` | 서버나 답변 생성기가 실패했다. 받은 글은 `failed`로 저장됐다 |

**순서**

- 정상: `response.created`, `message.created`, `chat.updated`, `delta` 반복, `output_text.done`, `chat.updated`, `response.completed`, `[DONE]`.
- 취소 API로 멈춤: 연결이 열려 있으면 `delta` 반복 뒤 `output_text.done`(받은 글이 있을 때만, `incomplete`), `chat.updated`, `response.completed`(`incomplete`), `[DONE]`.
- 클라이언트가 연결을 끊음: 서버는 아무것도 보내지 못한다. 받은 글을 `incomplete`로 저장한다.
- 실패: `delta` 반복 뒤 `response.failed`, `[DONE]`.

### `POST /api/chats/:id/responses/:responseId/cancel`

진행 중인 답변을 멈춘다. 서버가 받은 글을 저장하고 잠금을 푼 **뒤에** 응답한다. 그래서 이 응답을 받은 직후의 전송은 409가 나지 않는다.

| 상태 | 본문 | 때 |
| ---- | ---- | -- |
| 200 | `{ message: Message \| null }` | 멈췄다. `message`는 저장된 `incomplete` 답변, 첫 조각 전이었으면 `null` |
| 404 | `response_not_found` | 이 답변은 이미 끝났다. 클라이언트는 끝난 것으로 본다 |

클라이언트는 Stop에서 이 API를 부르고, 응답을 받으면 스트림을 닫는다. 취소 요청이 실패하면 연결을 끊는다. 서버는 연결 끊김도 멈춤으로 처리한다.

## 7. 오류 코드

| 상태 | code | 때 |
| ---- | ---- | -- |
| 400 | `invalid_request` | 본문, 쿼리, 커서가 스키마에 맞지 않는다 |
| 401 | `user_required` | `X-User-Id`가 없거나 모르는 사용자다 |
| 403 | `origin_rejected` | `Host`나 `Origin`이 허용 목록 밖이다 |
| 404 | `chat_not_found` | 채팅이 없거나 남의 것이다. 형식이 틀린 id도 같다 |
| 404 | `response_not_found` | 취소할 답변이 진행 중이 아니다 |
| 404 | `not_found` | 없는 API 경로 |
| 409 | `name_taken` | 이미 있는 사용자 이름 |
| 409 | `response_in_progress` | 이 채팅이 답변 중이다 |
| 409 | `duplicate_message` | 같은 `clientMessageId` |
| 409 | `too_many_pins` | 고정이 이미 20개 |
| 413 | `body_too_large` | 본문이 64KB를 넘는다 |
| 413 | `chat_too_long` | 메시지가 400개 |
| 415 | `unsupported_media_type` | 본문이 JSON이 아니다 |
| 500 | `internal_error` | 그 밖. 문구는 일반적인 말이고 자세한 것은 그 `X-Request-Id`의 로그에 있다 |
| 503 | `not_ready` | `/api/ready`가 실패했다 |

## 8. 운영 엔드포인트

사용자가 필요 없다.

| 요청 | 성공 | 실패 |
| ---- | ---- | ---- |
| `GET /api/health` | 200 `{ status: 'ok' }`. 프로세스가 요청을 받는다 | 없음 |
| `GET /api/ready` | 200 `{ status: 'ready' }`. RDB에 `SELECT 1`이 되고 데이터 폴더에 쓸 수 있다 | 503 `not_ready` |

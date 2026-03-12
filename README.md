# OpenClaw Codex CLI

루트 하나로 통합한 TypeScript 기반 OpenAI Codex OAuth 로그인 + 최소 채팅 CLI 예제입니다.

## 구성

- `src/login.ts`
  - OpenAI Codex OAuth 로그인 CLI
- `src/chat.ts`
  - 저장된 OAuth 토큰으로 모델을 호출하는 최소 채팅 CLI
- `src/login-system/`
  - 로그인 코어 로직

## `pi-ai`가 하는 일

이 프로젝트는 `@mariozechner/pi-ai`를 핵심 SDK로 사용합니다.

- OpenAI Codex OAuth 본체 수행
- 모델 목록/모델 선택
- OAuth 토큰을 API 키로 변환
- 만료된 OAuth 토큰 갱신
- 실제 모델 호출

즉, 로컬 코드는 앱 흐름을 감싸는 얇은 CLI이고, 실제 인증/모델 호출 엔진은 `pi-ai`가 담당합니다.

## 로컬 코드가 하는 일

- CLI 프롬프트 입출력
- 브라우저 열기
- `auth.json` 읽기/쓰기
- 최소 채팅 루프 제공

## 설치

```bash
npm install
```

## 로그인

```bash
npm run login
```

성공하면 루트의 `auth.json`에 OAuth 자격증명이 저장됩니다.

## 채팅

```bash
npm run chat
```

명령어:

- `/clear`: 대화 컨텍스트 초기화
- `/exit` 또는 `/quit`: 종료

## 자동 로그인 후 채팅

```bash
npm run bot
```

`auth.json`에 자격증명이 없으면 먼저 로그인한 뒤 채팅으로 이어집니다.

## 환경변수

- `CODEX_MODEL`
  - 기본값: `gpt-5.3-codex`
- `CODEX_TRANSPORT`
  - 기본값: `sse`
  - 허용값: `sse`, `websocket`, `auto`
- `CODEX_SYSTEM_PROMPT`
  - 기본값: `You are a helpful assistant. Reply in concise plain text.`

예시:

```bash
CODEX_MODEL=gpt-5.2-codex npm run chat
CODEX_TRANSPORT=sse npm run chat
CODEX_SYSTEM_PROMPT="You are a helpful coding assistant." npm run chat
```

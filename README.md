# Gemini Agent API

A small Fastify API that runs a Gemini 2.5 Flash agent with function calling. The agent can use tools (e.g. Stockholm time, calculator) and return a final text response.

## Setup

```bash
npm install
```

Create a `.env` file (or export in your shell):

```env
GEMINI_API_KEY=your_gemini_api_key
PORT=3000
```

Get an API key from [Google AI Studio](https://aistudio.google.com/apikey).

## Run

```bash
npm run dev
```

Server listens on `0.0.0.0:PORT` (default `3000`).

## API

### `GET /health`

Health check. Returns `{ ok: true }`.

### `POST /agent`

Send a message to the agent. Body (JSON):

```json
{ "message": "What time is it in Stockholm and what is 12 * 3 + 4?" }
```

Response:

```json
{
  "ok": true,
  "text": "Final answer from the model...",
  "toolCalls": [
    { "name": "get_time_stockholm", "args": {} },
    { "name": "calculator", "args": { "expression": "12*3+4" } }
  ]
}
```

## Agent tools

- **get_time_stockholm** — Current date/time in Europe/Stockholm.
- **calculator** — Evaluates a simple arithmetic expression (digits, `+`, `-`, `*`, `/`, parentheses).

## Stack

- [Fastify](https://fastify.io/)
- [@google/genai](https://www.npmjs.com/package/@google/genai) (Gemini 2.5 Flash)
- [Zod](https://zod.dev/) for request validation
- TypeScript, run with [tsx](https://github.com/privatenumber/tsx)

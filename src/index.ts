import Fastify from "fastify";
import { z } from "zod";
import { GoogleGenAI, FunctionCallingConfigMode, Type } from "@google/genai";

const app = Fastify({ logger: true });
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

const Body = z.object({
  message: z.string().min(1)
});

// ---- Tools the agent can use ----
function nowStockholm() {
  // Simple, deterministic “tool”
  const s = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Stockholm",
    dateStyle: "full",
    timeStyle: "long"
  }).format(new Date());
  return { now: s, timezone: "Europe/Stockholm" };
}

function calc(expression: string) {
  // Very basic calculator (safe-ish): allow digits, spaces, +-*/(). only
  if (!/^[0-9+\-*/().\s]+$/.test(expression)) {
    return { error: "Only digits and +-*/(). are allowed." };
  }
  // eslint-disable-next-line no-new-func
  const value = Function(`"use strict"; return (${expression});`)();
  return { expression, value };
}

// Function declarations for Gemini
const toolFns = [
  {
    name: "get_time_stockholm",
    description: "Get the current date/time in Europe/Stockholm.",
    parameters: { type: Type.OBJECT, properties: {}, required: [] }
  },
  {
    name: "calculator",
    description: "Evaluate a simple arithmetic expression, e.g. '12*3+4'.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        expression: { type: Type.STRING, description: "Arithmetic expression." }
      },
      required: ["expression"]
    }
  }
];

async function runAgent(userMessage: string) {
  // 1) Ask Gemini (with tool declarations)
  // 2) If Gemini requests function calls -> execute them
  // 3) Send results back -> get final answer
  const model = "gemini-2.5-flash"; // good default; you can swap later

  const contents: any[] = [
    {
      role: "user",
      parts: [{ text: userMessage }]
    }
  ];

  const config: any = {
    tools: [{ functionDeclarations: toolFns }],
    toolConfig: {
      functionCallingConfig: {
        mode: FunctionCallingConfigMode.AUTO
      }
    }
  };

  // First model call
  const first = await ai.models.generateContent({ model, contents, config });

  // If no tool call, just return text
  if (!first.functionCalls || first.functionCalls.length === 0) {
    return {
      text: first.text ?? "",
      toolCalls: []
    };
  }

  // Execute tool calls
  const toolCalls: { name?: string; args?: Record<string, unknown> }[] = [];
  const toolResponses: { role: string; parts: { functionResponse: { name?: string; response: unknown } }[] }[] = [];

  for (const fc of first.functionCalls) {
    toolCalls.push({ name: fc.name, args: fc.args });

    let result: any;
    if (fc.name === "get_time_stockholm") result = nowStockholm();
    else if (fc.name === "calculator") result = calc(String(fc.args?.expression ?? ""));
    else result = { error: `Unknown tool: ${fc.name}` };

    toolResponses.push({
      role: "user",
      parts: [{
        functionResponse: {
          name: fc.name,
          response: result
        }
      }]
    });
  }

  // Second model call (give it tool outputs)
  const final = await ai.models.generateContent({
    model,
    contents: [...contents, ...toolResponses],
    config
  });

  return {
    text: final.text ?? "",
    toolCalls
  };
}

app.get("/health", async () => ({ ok: true }));

app.post("/agent", async (req, reply) => {
  const parsed = Body.safeParse(req.body);
  if (!parsed.success) return reply.status(400).send({ error: "Send { message: string }" });

  const out = await runAgent(parsed.data.message);
  return { ok: true, ...out };
});

await app.listen({ host: "0.0.0.0", port: Number(process.env.PORT ?? 3000) });
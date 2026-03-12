import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import type { LoginPrompter, ProgressHandle, PromptTextParams } from "./login-system/types.js";

async function ask(question: string): Promise<string> {
  const rl = readline.createInterface({ input, output });
  try {
    return await rl.question(question);
  } finally {
    rl.close();
  }
}

export function createCliPrompter(): LoginPrompter {
  return {
    async note(message, title) {
      const prefix = title ? `[${title}]` : "[Note]";
      console.log(`${prefix}\n${message}\n`);
    },

    async text(params: PromptTextParams) {
      const placeholder = params.placeholder ? ` (${params.placeholder})` : "";
      while (true) {
        const value = await ask(`${params.message}${placeholder}: `);
        const error = params.validate ? params.validate(value) : undefined;
        if (!error) {
          return value;
        }
        console.error(`Invalid input: ${error}`);
      }
    },

    progress(label): ProgressHandle {
      console.log(label);
      return {
        update(message) {
          console.log(message);
        },
        stop(message) {
          if (message) {
            console.log(message);
          }
        },
      };
    },
  };
}

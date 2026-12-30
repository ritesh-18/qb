import type { ToolCall, ToolSpec } from './llm';
import { validateArgs, type ParamSchema } from './schema';

export interface Tool {
  name: string;
  description: string;
  parameters: ParamSchema;
  handler: (args: Record<string, unknown>) => Promise<unknown>;
}

/** What the model sees for one tool call. execute() never throws: errors become results. */
export interface ToolResult {
  ok: boolean;
  output: string;
}

export class ToolRegistry {
  private readonly tools = new Map<string, Tool>();

  register(tool: Tool): this {
    if (this.tools.has(tool.name)) throw new Error(`tool "${tool.name}" is already registered`);
    this.tools.set(tool.name, tool);
    return this;
  }

  specs(): ToolSpec[] {
    return [...this.tools.values()].map(({ name, description, parameters }) => ({ name, description, parameters }));
  }

  async execute(call: ToolCall): Promise<ToolResult> {
    const tool = this.tools.get(call.name);
    if (!tool) return { ok: false, output: `unknown tool "${call.name}"` };

    let args: unknown;
    try {
      args = JSON.parse(call.arguments || '{}');
    } catch {
      return { ok: false, output: 'arguments are not valid JSON' };
    }

    const check = validateArgs(tool.parameters, args);
    const problems = check.errors.join('; ');
    if (!check.valid) return { ok: false, output: `invalid arguments: ${problems}` };

    try {
      return await this.run(tool, args as Record<string, unknown>);
    } catch (err) {
      return { ok: false, output: `tool error: ${err instanceof Error ? err.message : String(err)}` };
    }
  }

  private async run(tool: Tool, args: Record<string, unknown>): Promise<ToolResult> {
    const result = await tool.handler(args);
    return { ok: true, output: typeof result === 'string' ? result : JSON.stringify(result) };
  }
}

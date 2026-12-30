import { ToolRegistry, type ToolCall } from '../src/index';

export function call(id: string, name: string, args: Record<string, unknown>): ToolCall {
  return { id, name, arguments: JSON.stringify(args) };
}

/** Lets other pending promises run first. Deterministic, no timers. */
export async function ticks(n: number): Promise<void> {
  for (let i = 0; i < n; i++) await Promise.resolve();
}

/** A registry with a few realistic tools. Weather for Delhi is slow, Chennai fast. */
export function makeRegistry() {
  const handled: Array<{ tool: string; args: Record<string, unknown> }> = [];
  const temps: Record<string, number> = { Delhi: 41, Chennai: 34, Shimla: 18 };
  const registry = new ToolRegistry()
    .register({
      name: 'get_weather',
      description: 'Current temperature for an Indian city',
      parameters: { properties: { city: { type: 'string' } }, required: ['city'] },
      handler: async (args) => {
        handled.push({ tool: 'get_weather', args });
        const city = String(args.city);
        await ticks(city === 'Delhi' ? 10 : 1);
        return { city, tempC: temps[city] };
      },
    })
    .register({
      name: 'track_order',
      description: 'Look up a Flipkart-style order',
      parameters: { properties: { orderId: { type: 'string' } }, required: ['orderId'] },
      handler: async (args) => {
        handled.push({ tool: 'track_order', args });
        await ticks(2);
        throw new Error(`courier API timed out for ${String(args.orderId)}`);
      },
    });
  return { registry, handled };
}

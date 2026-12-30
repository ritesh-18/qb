// Write your solution here. Keep exported names and signatures.

type Base = { description?: string; optional?: boolean };

export type ParamSpec =
  | (Base & { type: 'string'; enum?: string[] })
  | (Base & { type: 'number' | 'integer' | 'boolean' })
  | (Base & { type: 'array'; items: ParamSpec }) // L2
  | (Base & { type: 'object'; properties: Record<string, ParamSpec> }); // L2

export type JsonSchema = {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  description?: string;
  enum?: string[];
  items?: JsonSchema;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: false;
};

export type ToolDefinition = { name: string; description: string; input_schema: JsonSchema };

// L1 (L2 adds optional, enum, array and object)
export function toJsonSchema(spec: ParamSpec): JsonSchema {
  throw new Error('TODO');
}

export function buildTool(name: string, description: string, params: Record<string, ParamSpec>): ToolDefinition {
  throw new Error('TODO');
}

// L3
export function toTypeScript(name: string, params: Record<string, ParamSpec>): string {
  throw new Error('TODO');
}

export function validate(schema: JsonSchema, value: unknown): string[] {
  throw new Error('TODO');
}

export function validateExamples(tool: ToolDefinition, examples: unknown[]): Array<{ index: number; errors: string[] }> {
  throw new Error('TODO');
}

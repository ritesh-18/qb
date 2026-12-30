// Reference solution for 032 · ReAct output parser.

export type ReActStep =
  | { type: 'action'; thought?: string; action: string; actionInput: string }
  | { type: 'final'; thought?: string; answer: string };

export class ReActParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReActParseError';
  }
}

type Label = 'thought' | 'action' | 'input' | 'final' | 'observation';

// One regex for every label variant: optional markdown bold, any case,
// "Action Input" / "Action_Input" / "ActionInput", spaces before the colon.
const LABEL_RE =
  /^\s*\**\s*(thought|action\s*_?\s*input|action|final\s*answer|observation)\s*\**\s*:\s*\**[ \t]*(.*)$/i;

function labelOf(raw: string): Label {
  const l = raw.toLowerCase().replace(/[\s_]/g, '');
  if (l === 'thought') return 'thought';
  if (l === 'action') return 'action';
  if (l === 'actioninput') return 'input';
  if (l === 'finalanswer') return 'final';
  return 'observation';
}

function stripFences(s: string): string {
  const m = /^```[\w-]*\s*\n?([\s\S]*?)\n?\s*```$/.exec(s.trim());
  return (m ? m[1]! : s).trim();
}

function stripQuotes(s: string): string {
  return s.trim().replace(/^[`'"]+|[`'"]+$/g, '').trim();
}

export function parseReAct(text: string): ReActStep {
  const lines = text.split(/\r?\n/);
  const fields: Partial<Record<Label, string[]>> = {};
  let current: Label | undefined;

  for (const line of lines) {
    const m = LABEL_RE.exec(line);
    if (current === 'final') {
      // Everything after "Final Answer:" belongs to the answer.
      fields.final!.push(line);
      continue;
    }
    if (m) {
      const label = labelOf(m[1]!);
      if (label === 'observation') break; // the model invented an observation: ignore the rest
      if (label === 'final' && fields.action) {
        throw new ReActParseError('Output has both an Action and a Final Answer');
      }
      // A second Thought/Action after a complete action: keep only the first action.
      if ((label === 'thought' || label === 'action') && fields.action && fields.input) break;
      if (fields[label]) break; // a repeated label also starts a new step
      fields[label] = [m[2]!];
      current = label;
    } else if (current) {
      fields[current]!.push(line);
    }
  }

  const join = (k: Label) => (fields[k] ? fields[k]!.join('\n').trim() : undefined);
  const thought = join('thought') || undefined;

  if (fields.final) {
    const answer = join('final')!;
    if (!answer) throw new ReActParseError('Final Answer is empty');
    return thought === undefined ? { type: 'final', answer } : { type: 'final', thought, answer };
  }
  if (fields.action) {
    const action = stripQuotes(join('action')!);
    if (!action) throw new ReActParseError('Action name is empty');
    if (!fields.input) throw new ReActParseError(`Action "${action}" has no Action Input`);
    const actionInput = stripFences(join('input')!);
    return thought === undefined
      ? { type: 'action', action, actionInput }
      : { type: 'action', thought, action, actionInput };
  }
  throw new ReActParseError('Could not find an Action or a Final Answer');
}

// ---------- L3 ----------

export type Tool = (input: string) => Promise<string> | string;

export type ReActTraceStep = {
  thought: string;
  action: string;
  actionInput: string;
  observation: string;
};

export type ReActOptions = {
  llm: (prompt: string) => Promise<string>;
  tools: Record<string, Tool>;
  question: string;
  maxSteps?: number;
  maxObservationChars?: number;
};

export class MaxStepsError extends Error {
  constructor(public readonly steps: ReActTraceStep[]) {
    super(`Agent did not finish within ${steps.length} steps`);
    this.name = 'MaxStepsError';
  }
}

export const PARSE_ERROR_OBSERVATION =
  'Error: could not parse your output. Reply with "Action:" and "Action Input:", or with "Final Answer:".';

export function truncateObservation(obs: string, max: number): string {
  return obs.length <= max ? obs : obs.slice(0, max) + '...[truncated]';
}

export function renderScratchpad(steps: ReActTraceStep[]): string {
  return steps
    .map(
      (s) =>
        `Thought: ${s.thought}\nAction: ${s.action}\nAction Input: ${s.actionInput}\nObservation: ${s.observation}\n`,
    )
    .join('');
}

export async function runReAct(
  opts: ReActOptions,
): Promise<{ answer: string; steps: ReActTraceStep[] }> {
  const maxSteps = opts.maxSteps ?? 8;
  const maxObs = opts.maxObservationChars ?? 2000;
  const steps: ReActTraceStep[] = [];

  while (steps.length < maxSteps) {
    const prompt = `Question: ${opts.question}\n${renderScratchpad(steps)}`;
    const output = await opts.llm(prompt);

    let step: ReActStep;
    try {
      step = parseReAct(output);
    } catch (err) {
      if (!(err instanceof ReActParseError)) throw err;
      // Feed the error back so the model can correct itself. It still costs a step.
      steps.push({ thought: '', action: '', actionInput: '', observation: PARSE_ERROR_OBSERVATION });
      continue;
    }

    if (step.type === 'final') return { answer: step.answer, steps };

    const tool = opts.tools[step.action];
    let observation: string;
    if (!tool) {
      observation = `Error: unknown tool "${step.action}". Available: ${Object.keys(opts.tools).join(', ')}`;
    } else {
      try {
        observation = String(await tool(step.actionInput));
      } catch (err) {
        observation = `Error: ${err instanceof Error ? err.message : String(err)}`;
      }
    }
    steps.push({
      thought: step.thought ?? '',
      action: step.action,
      actionInput: step.actionInput,
      observation: truncateObservation(observation, maxObs),
    });
  }
  throw new MaxStepsError(steps);
}

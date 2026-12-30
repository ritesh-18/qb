export class TemplateError extends Error {
  override name = 'TemplateError';
}

export class MissingVariableError extends TemplateError {
  override name = 'MissingVariableError';
  constructor(public readonly variable: string) {
    super(`missing variable: ${variable}`);
  }
}

export type Vars = Record<string, unknown>;
export type RenderOptions = {
  escape?: (value: string) => string; // L2
  partials?: Record<string, string>; // L3
  maxDepth?: number; // L3, default 10
};
export type Section = { name: string; content: string; priority: number; required?: boolean };
export type BuildResult = { text: string; included: string[]; dropped: string[]; tokens: number };

// ---------- tokenize + parse ----------

type Node =
  | { t: 'text'; value: string }
  | { t: 'var'; path: string }
  | { t: 'if'; path: string; then: Node[]; else: Node[] }
  | { t: 'each'; path: string; body: Node[] }
  | { t: 'partial'; name: string };

type Token = { t: 'text'; value: string } | { t: 'tag'; body: string };

const PATH = /^(?:@index|this(?:\.[A-Za-z_]\w*)*|[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)$/;

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let text = '';
  let i = 0;
  while (i < src.length) {
    const j = src.indexOf('{{', i);
    if (j === -1) {
      text += src.slice(i);
      break;
    }
    if (j > 0 && src[j - 1] === '\\') {
      // \{{ is a literal "{{"; keep scanning after it as plain text
      text += src.slice(i, j - 1) + '{{';
      i = j + 2;
      continue;
    }
    text += src.slice(i, j);
    const k = src.indexOf('}}', j + 2);
    if (k === -1) throw new TemplateError(`unclosed tag at position ${j}`);
    if (text) out.push({ t: 'text', value: text });
    text = '';
    out.push({ t: 'tag', body: src.slice(j + 2, k).trim() });
    i = k + 2;
  }
  if (text) out.push({ t: 'text', value: text });
  return out;
}

function checkPath(path: string, tag: string): string {
  if (!PATH.test(path)) throw new TemplateError(`invalid tag: {{${tag}}}`);
  return path;
}

function parse(src: string): Node[] {
  type Frame = { node: Extract<Node, { t: 'if' | 'each' }>; target: Node[]; inElse: boolean };
  const root: Node[] = [];
  const stack: Frame[] = [];
  const current = () => {
    const top = stack[stack.length - 1];
    return top ? top.target : root;
  };

  for (const tok of tokenize(src)) {
    if (tok.t === 'text') {
      current().push(tok);
      continue;
    }
    const b = tok.body;
    if (b === '') throw new TemplateError('empty tag {{}}');
    if (b.startsWith('#')) {
      const m = /^#(if|each)\s+(.+)$/.exec(b);
      if (!m) throw new TemplateError(`unknown block: {{${b}}}`);
      const path = checkPath(m[2]!.trim(), b);
      const node: Frame['node'] = m[1] === 'if' ? { t: 'if', path, then: [], else: [] } : { t: 'each', path, body: [] };
      current().push(node);
      stack.push({ node, target: node.t === 'if' ? node.then : node.body, inElse: false });
    } else if (b.startsWith('/')) {
      const top = stack.pop();
      if (!top || `/${top.node.t}` !== b) throw new TemplateError(`unexpected {{${b}}}`);
    } else if (b === 'else') {
      const top = stack[stack.length - 1];
      if (!top || top.node.t !== 'if' || top.inElse) throw new TemplateError('unexpected {{else}}');
      top.inElse = true;
      top.target = top.node.else;
    } else if (b.startsWith('>')) {
      const name = b.slice(1).trim();
      if (!name) throw new TemplateError('partial needs a name');
      current().push({ t: 'partial', name });
    } else {
      current().push({ t: 'var', path: checkPath(b, b) });
    }
  }
  const open = stack.pop();
  if (open) throw new TemplateError(`unclosed block: {{#${open.node.t} ${open.node.path}}}`);
  return root;
}

// ---------- render ----------

type Scope = { item: unknown; index: number };
type Ctx = { vars: Vars; scopes: Scope[]; opts: RenderOptions; depth: number };

function lookup(path: string, ctx: Ctx): unknown {
  const parts = path.split('.');
  let cur: unknown;
  if (parts[0] === 'this' || parts[0] === '@index') {
    const scope = ctx.scopes[ctx.scopes.length - 1];
    if (!scope) throw new TemplateError(`${parts[0]} used outside {{#each}}`);
    if (parts[0] === '@index') return scope.index;
    cur = scope.item;
    parts.shift();
  } else {
    cur = ctx.vars;
  }
  for (const p of parts) {
    // Own properties only, so {{constructor}} or {{__proto__}} can't reach built-ins.
    if (typeof cur !== 'object' || cur === null || !Object.hasOwn(cur, p)) return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return cur;
}

const truthy = (v: unknown) => (Array.isArray(v) ? v.length > 0 : Boolean(v));

function renderNodes(nodes: Node[], ctx: Ctx): string {
  let out = '';
  for (const n of nodes) {
    switch (n.t) {
      case 'text':
        out += n.value;
        break;
      case 'var': {
        const v = lookup(n.path, ctx);
        if (v === undefined || v === null) throw new MissingVariableError(n.path);
        if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') {
          throw new TemplateError(`cannot render ${Array.isArray(v) ? 'an array' : typeof v} for {{${n.path}}}`);
        }
        const s = String(v);
        out += ctx.opts.escape ? ctx.opts.escape(s) : s; // inserted as data, never parsed again
        break;
      }
      case 'if':
        out += renderNodes(truthy(lookup(n.path, ctx)) ? n.then : n.else, ctx);
        break;
      case 'each': {
        const list = lookup(n.path, ctx);
        if (list === undefined || list === null) throw new MissingVariableError(n.path);
        if (!Array.isArray(list)) throw new TemplateError(`{{#each ${n.path}}} needs an array`);
        list.forEach((item, index) => {
          out += renderNodes(n.body, { ...ctx, scopes: [...ctx.scopes, { item, index }] });
        });
        break;
      }
      case 'partial': {
        const src = ctx.opts.partials?.[n.name];
        if (src === undefined) throw new TemplateError(`unknown partial: ${n.name}`);
        const maxDepth = ctx.opts.maxDepth ?? 10;
        if (ctx.depth + 1 > maxDepth) throw new TemplateError(`partial depth limit (${maxDepth}) exceeded at ${n.name}`);
        out += renderNodes(parse(src), { ...ctx, depth: ctx.depth + 1 });
        break;
      }
    }
  }
  return out;
}

export function render(template: string, vars: Vars, opts: RenderOptions = {}): string {
  return renderNodes(parse(template), { vars, scopes: [], opts, depth: 0 });
}

// ---------- L3: token-budgeted prompt ----------

export function buildPrompt(
  sections: Section[],
  budget: number,
  countTokens: (text: string) => number,
  separator = '\n\n',
): BuildResult {
  if (!Number.isFinite(budget) || budget < 0) throw new RangeError('budget must be a number >= 0');
  const live = sections.filter((s) => s.content.trim() !== '');
  const keep = new Set(live);
  const dropped: string[] = [];

  const assemble = () => live.filter((s) => keep.has(s)).map((s) => s.content).join(separator);
  let text = assemble();
  let tokens = countTokens(text);
  while (tokens > budget) {
    // Lowest priority first; on a tie, drop the later section (earlier ones usually set context).
    let victim: Section | undefined;
    for (const s of live) {
      if (!keep.has(s) || s.required) continue;
      if (!victim || s.priority <= victim.priority) victim = s;
    }
    if (!victim) throw new TemplateError(`required sections need ${tokens} tokens, over the budget of ${budget}`);
    keep.delete(victim);
    dropped.push(victim.name);
    text = assemble();
    tokens = countTokens(text);
  }
  return { text, included: live.filter((s) => keep.has(s)).map((s) => s.name), dropped, tokens };
}

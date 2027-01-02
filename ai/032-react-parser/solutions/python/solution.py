# Approach
# L1: scan line by line. A single regex recognises a label at the start of a line;
#     text up to the next label belongs to the current label. Validate at the end.
# L2: the same regex tolerates case, spacing, markdown bold and Action_Input/ActionInput.
#     Final Answer swallows the rest of the text; an invented Observation or a second
#     action ends the parse; fences and quotes are stripped from the values.
# L3: the loop renders "Question: ...\n" + scratchpad, parses the reply, runs the tool
#     (unknown tool / tool error / parse error all become observations) and raises
#     MaxStepsError carrying the trace after max_steps.

import inspect

PARSE_ERROR_OBSERVATION = (
    'Error: could not parse your output. Reply with "Action:" and "Action Input:", or with "Final Answer:".'
)


class ReActParseError(Exception):
    pass


_LABEL_RE = re.compile(
    r'^\s*\**\s*(thought|action\s*_?\s*input|action|final\s*answer|observation)\s*\**\s*:\s*\**[ \t]*(.*)$',
    re.IGNORECASE,
)
_LABELS = {'thought': 'thought', 'action': 'action', 'actioninput': 'input', 'finalanswer': 'final'}
_FENCE_RE = re.compile(r'^```[\w-]*\s*\n?([\s\S]*?)\n?\s*```$')


def _label_of(raw: str) -> str:
    return _LABELS.get(re.sub(r'[\s_]', '', raw.lower()), 'observation')


def _strip_fences(s: str) -> str:
    m = _FENCE_RE.match(s.strip())
    return (m.group(1) if m else s).strip()


def _strip_quotes(s: str) -> str:
    return re.sub(r'^[`\'"]+|[`\'"]+$', '', s.strip()).strip()


def parse_re_act(text: str) -> Any:
    fields: Dict[str, List[str]] = {}
    current = None
    for line in re.split(r'\r?\n', text):
        if current == 'final':  # everything after "Final Answer:" is the answer
            fields['final'].append(line)
            continue
        m = _LABEL_RE.match(line)
        if m:
            label = _label_of(m.group(1))
            if label == 'observation':
                break  # the model invented an observation: ignore the rest
            if label == 'final' and 'action' in fields:
                raise ReActParseError('Output has both an Action and a Final Answer')
            if label in ('thought', 'action') and 'action' in fields and 'input' in fields:
                break  # a second action: keep the first
            if label in fields:
                break
            fields[label] = [m.group(2)]
            current = label
        elif current:
            fields[current].append(line)

    def joined(k: str) -> Optional[str]:
        return '\n'.join(fields[k]).strip() if k in fields else None

    thought = joined('thought') or None
    step: Dict[str, Any] = {}
    if 'final' in fields:
        answer = joined('final')
        if not answer:
            raise ReActParseError('Final Answer is empty')
        step = {'type': 'final', 'answer': answer}
    elif 'action' in fields:
        action = _strip_quotes(joined('action'))
        if not action:
            raise ReActParseError('Action name is empty')
        if 'input' not in fields:
            raise ReActParseError(f'Action "{action}" has no Action Input')
        step = {'type': 'action', 'action': action, 'actionInput': _strip_fences(joined('input'))}
    else:
        raise ReActParseError('Could not find an Action or a Final Answer')
    if thought is not None:
        step['thought'] = thought
    return step


async def _value(x: Any) -> Any:
    """Callbacks may be sync or async; await the result only when it is awaitable."""
    return await x if inspect.isawaitable(x) else x


def truncate_observation(obs: str, max: int) -> str:
    return obs if len(obs) <= max else obs[:max] + '...[truncated]'


def render_scratchpad(steps: List[dict]) -> str:
    return ''.join(
        f"Thought: {s['thought']}\nAction: {s['action']}\nAction Input: {s['actionInput']}\nObservation: {s['observation']}\n"
        for s in steps
    )


async def run_re_act(opts: dict) -> dict:
    llm, tools, question = opts['llm'], opts['tools'], opts['question']
    max_steps = opts.get('maxSteps') or 8
    max_obs = opts.get('maxObservationChars') or 2000
    steps: List[dict] = []
    while len(steps) < max_steps:
        output = await llm(f'Question: {question}\n' + render_scratchpad(steps))
        try:
            step = parse_re_act(output)
        except ReActParseError:
            steps.append({'thought': '', 'action': '', 'actionInput': '', 'observation': PARSE_ERROR_OBSERVATION})
            continue
        if step['type'] == 'final':
            return {'answer': step['answer'], 'steps': steps}
        tool = tools.get(step['action'])
        if tool is None:
            observation = f"Error: unknown tool \"{step['action']}\". Available: {', '.join(tools)}"
        else:
            try:
                observation = str(await _value(tool(step['actionInput'])))
            except Exception as err:
                observation = f'Error: {err}'
        steps.append({
            'thought': step.get('thought', ''),
            'action': step['action'],
            'actionInput': step['actionInput'],
            'observation': truncate_observation(observation, max_obs),
        })
    raise MaxStepsError(steps)

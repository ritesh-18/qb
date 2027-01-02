# L1: a guarded agent loop: check the step budget before each model call, add its tokens,
#     then stop on the token budget, a final answer, or no action. Unknown or failing tools
#     become "error: ..." observations instead of crashing the run.
# L2: price each tool call before running it (stop if it would exceed maxCost; failed calls
#     are still charged); dangerous tools need confirm() to approve, and with no confirmer
#     the answer is no.
# L3: a KillSwitch checked before every model call and after every await that could have
#     taken a while; every event goes into a trace ending with a `stop` event, and explain()
#     turns that into one sentence.


class KillSwitch:  # L3
    def __init__(self):
        self._reason = None

    def kill(self, reason='killed by operator'):
        if self._reason is None:  # the first reason wins
            self._reason = reason

    @property
    def killed(self):
        return self._reason is not None

    @property
    def reason(self):
        return self._reason


def _num(x):
    """Format a number the way a JavaScript template string would."""
    if isinstance(x, float):
        if math.isinf(x):
            return 'Infinity' if x > 0 else '-Infinity'
        if x.is_integer():
            return str(int(x))
    return str(x)


def _or(value, default):
    return default if value is None else value


async def run_agent(llm, tools, opts):  # L1, L2, L3
    max_steps, max_tokens = opts.get('maxSteps'), opts.get('maxTokens')
    tool_costs = _or(opts.get('toolCosts'), {})
    max_cost = _or(opts.get('maxCost'), math.inf)
    dangerous = _or(opts.get('dangerousTools'), [])
    confirm = opts.get('confirm')
    kill_switch = opts.get('killSwitch')
    if not isinstance(max_steps, (int, float)) or not float(max_steps).is_integer() or max_steps < 1:
        raise ValueError('maxSteps must be a positive integer')
    if not (isinstance(max_tokens, (int, float)) and max_tokens > 0):
        raise ValueError('maxTokens must be > 0')
    if not max_cost >= 0:
        raise ValueError('maxCost must be >= 0')

    trace, history = [], []
    steps = tokens = cost = 0

    def stop(reason, detail, output=None):
        trace.append({'type': 'stop', 'step': steps, 'reason': reason, 'detail': detail})
        result = {'reason': reason, 'steps': steps, 'tokens': tokens, 'cost': cost, 'trace': trace}
        if output is not None:
            result['output'] = output
        return result

    def killed():
        return kill_switch is not None and kill_switch.killed

    while True:
        if killed():
            return stop('killed', kill_switch.reason)
        if steps >= max_steps:
            return stop('max_steps', f'reached maxSteps ({_num(max_steps)})')

        steps += 1
        step = await llm(list(history))
        tokens += step['tokens']
        trace.append({'type': 'llm', 'step': steps, 'tokens': step['tokens'], 'totalTokens': tokens})

        # The kill switch may have been pulled while we were waiting on the model.
        if killed():
            return stop('killed', kill_switch.reason)
        if tokens > max_tokens:
            return stop('max_tokens', f'used {_num(tokens)} of {_num(max_tokens)} tokens')
        if step.get('final') is not None:
            return stop('done', 'final answer', step['final'])
        call = step.get('toolCall')
        if not call:
            return stop('no_action', 'model returned neither a final answer nor a tool call')

        name = call['name']
        tool = tools.get(name)
        if tool is None:
            message = f'unknown tool {name}'
            trace.append({'type': 'error', 'step': steps, 'name': name, 'message': message})
            history.append({'tool': name, 'result': f'error: {message}'})
            continue

        # Check the cost before running: a budget only helps if it stops the spend.
        price = tool_costs.get(name, 0)
        if cost + price > max_cost:
            return stop('max_cost', f'tool "{name}" costs {_num(price)}, would bring cost to '
                                    f'{_num(cost + price)} of {_num(max_cost)}')

        if name in dangerous:
            approved = await confirm(call) if confirm is not None else False  # no confirmer means no
            if killed():
                return stop('killed', kill_switch.reason)
            if not approved:
                trace.append({'type': 'denied', 'step': steps, 'name': name})
                history.append({'tool': name, 'result': 'denied: the user did not confirm this action'})
                continue

        try:
            result = await tool(call.get('args'))
        except Exception as err:
            message = str(err)
            trace.append({'type': 'error', 'step': steps, 'name': name, 'message': message})
            result = f'error: {message}'
        cost += price  # the call was made, so it is paid for even if it failed
        trace.append({'type': 'tool', 'step': steps, 'name': name, 'cost': price, 'totalCost': cost})
        history.append({'tool': name, 'result': result})


def explain(result):  # L3
    steps = result['steps']
    s = f"{_num(steps)} step{'' if steps == 1 else 's'}"
    if result['reason'] == 'done':
        return f"Finished after {s}: {_num(result['tokens'])} tokens, cost {_num(result['cost'])}."
    trace = result.get('trace') or []
    last = trace[-1] if trace else None
    detail = last['detail'] if last and last.get('type') == 'stop' else 'no detail'
    return f"Stopped ({result['reason']}) after {s}: {detail}."

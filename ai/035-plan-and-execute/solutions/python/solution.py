# Approach
# L1: ask the planner once, validate (unique ids), then run steps in plan order, giving the
#     executor a copy of the results so far.
# L2: when a step fails, replan with {goal, completed, failure}; the new plan replaces the
#     remaining steps and ids already in results are skipped. After max_replans, raise
#     PlanFailedError.
# L3: validate_plan also checks unknown dependencies and cycles (three-colour DFS). The
#     scheduler keeps up to `concurrency` asyncio tasks running and always starts the first
#     ready step in plan order; after a failure it starts nothing new and drains the rest.
import asyncio


def validate_plan(steps: List[dict], completed: Optional[Set[str]] = None) -> None:
    completed = completed or set()
    by_id: Dict[str, dict] = {}
    for s in steps:
        if s['id'] in by_id:
            raise Exception(f"duplicate step id \"{s['id']}\"")
        by_id[s['id']] = s
    for s in steps:
        for d in s.get('dependsOn') or []:
            if d not in by_id and d not in completed:
                raise Exception(f"step \"{s['id']}\" has unknown dependency \"{d}\"")

    colour: Dict[str, int] = {}  # 0 new, 1 on the current path, 2 finished

    def visit(sid: str, path: List[str]) -> None:
        c = colour.get(sid, 0)
        if c == 2:
            return
        if c == 1:
            raise Exception('dependency cycle: ' + ' -> '.join(path + [sid]))
        colour[sid] = 1
        for d in by_id[sid].get('dependsOn') or []:
            if d in by_id:
                visit(d, path + [sid])
        colour[sid] = 2

    for s in steps:
        visit(s['id'], [])


async def _run_plan(plan: List[dict], executor: Callable, concurrency: int,
                    results: Dict[str, str], order: List[str]) -> Optional[dict]:
    """Run one plan; return the first failure as {id, error}, or None if all steps succeed."""
    todo = [s for s in plan if s['id'] not in results]
    running: Dict[asyncio.Task, str] = {}
    failure = None

    async def run_step(step: dict):
        try:
            return True, str(await executor(step, dict(results)))
        except Exception as err:
            return False, str(err)

    while todo or running:
        if failure is None:
            for step in todo:
                if len(running) >= concurrency:
                    break
                sid = step['id']
                if sid in running.values() or not all(d in results for d in step.get('dependsOn') or []):
                    continue
                order.append(sid)
                running[asyncio.ensure_future(run_step(step))] = sid
        if not running:
            break
        done, _ = await asyncio.wait(list(running), return_when=asyncio.FIRST_COMPLETED)
        for task in [t for t in running if t in done]:  # handle in start order
            sid = running.pop(task)
            todo = [s for s in todo if s['id'] != sid]
            ok, value = task.result()
            if ok:
                results[sid] = value
            elif failure is None:
                failure = {'id': sid, 'error': value}
    return failure


async def plan_and_execute(opts: dict) -> dict:
    goal, planner, executor = opts['goal'], opts['planner'], opts['executor']
    max_replans = opts.get('maxReplans')
    max_replans = 2 if max_replans is None else max_replans
    concurrency = max(1, opts.get('concurrency') or 1)
    results: Dict[str, str] = {}
    order: List[str] = []
    replans = 0

    plan = await planner({'goal': goal, 'completed': {}})
    if not plan:
        raise Exception('planner returned an empty plan')
    validate_plan(plan)

    while True:
        failure = await _run_plan(plan, executor, concurrency, results, order)
        if failure is None:
            return {'results': results, 'order': order, 'replans': replans}
        if replans >= max_replans:
            raise PlanFailedError(failure['id'], failure['error'], dict(results))
        replans += 1
        plan = await planner({
            'goal': goal,
            'completed': dict(results),
            'failure': {'stepId': failure['id'], 'error': failure['error']},
        })
        validate_plan(plan, set(results))

# L1/L2: stack of survivors; a left-mover fights right-movers on top until it or they die -- O(n).
# L3: sort robots by position, then the same stack of right-movers, tracking health -- O(n log n).


def asteroid_collision(asteroids: List[int]) -> List[int]:
    stack = []
    for a in asteroids:
        if a == 0:
            raise ValueError("asteroid size must be non-zero")
        alive = True
        while alive and a < 0 and stack and stack[-1] > 0:
            top = stack[-1]
            if top < -a:
                stack.pop()        # top explodes, keep checking
            else:
                if top == -a:
                    stack.pop()    # both explode
                alive = False
        if alive:
            stack.append(a)
    return stack


def robot_collisions(positions: List[int], healths: List[int], directions: str) -> List[int]:
    n = len(positions)
    if len(healths) != n or len(directions) != n:
        raise ValueError("input lengths differ")
    hp = list(healths)
    right_movers = []  # alive robots moving right, nearest on top
    for i in sorted(range(n), key=positions.__getitem__):
        if directions[i] == "R":
            right_movers.append(i)
            continue
        while hp[i] > 0 and right_movers:
            j = right_movers[-1]
            if hp[j] < hp[i]:
                right_movers.pop()
                hp[j] = 0
                hp[i] -= 1
            elif hp[j] > hp[i]:
                hp[i] = 0
                hp[j] -= 1
            else:
                right_movers.pop()
                hp[i] = hp[j] = 0
    return [h for h in hp if h > 0]

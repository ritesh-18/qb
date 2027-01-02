# L1/L2: sort by position, closest to the target first; a car that arrives strictly later than
#        the fleet ahead starts a new fleet -- O(n log n).
# L3: right-to-left monotonic stack of cars ahead that could still be hit -- O(n).


def car_fleet(target: int, position: List[int], speed: List[int]) -> int:
    if len(position) != len(speed):
        raise ValueError("position and speed lengths differ")
    if len(set(position)) != len(position):
        raise ValueError("duplicate positions")
    for p, v in zip(position, speed):
        if p < 0 or p >= target:
            raise ValueError(f"position {p} out of range")
        if v <= 0:
            raise ValueError("speed must be positive")

    fleets = 0
    slowest_ahead = 0.0  # arrival time of the fleet directly ahead
    for p, v in sorted(zip(position, speed), reverse=True):
        time = (target - p) / v
        if time > slowest_ahead:  # can't catch the fleet ahead: leads a new fleet
            fleets += 1
            slowest_ahead = time
    return fleets


def collision_times(cars: List[List[int]]) -> List[float]:
    n = len(cars)
    answer = [-1.0] * n
    stack = []  # cars ahead that car i might hit, nearest on top
    for i in range(n - 1, -1, -1):
        p, v = cars[i]
        while stack:
            j = stack[-1]
            pj, vj = cars[j]
            if v <= vj:
                stack.pop()  # can never catch j
                continue
            t = (pj - p) / (v - vj)
            if 0 < answer[j] < t:
                stack.pop()  # j merges into the car ahead before we reach it
                continue
            answer[i] = t
            break
        stack.append(i)
    return answer

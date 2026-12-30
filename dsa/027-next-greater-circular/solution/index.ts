export function nextGreaterCircular(nums: number[]): number[] {
  const n = nums.length;
  const answer = new Array<number>(n).fill(-1);
  const stack: number[] = []; // indices waiting for a greater value; values decrease upwards
  // Walk the array twice so the elements at the end can see the ones at the start.
  for (let k = 0; k < 2 * n; k++) {
    const i = k % n;
    const x = nums[i]!;
    while (stack.length > 0 && nums[stack[stack.length - 1]!]! < x) {
      answer[stack.pop()!] = x;
    }
    if (k < n) stack.push(i); // on the second lap we only resolve, never wait again
  }
  return answer;
}

export function secondGreater(nums: number[]): number[] {
  const n = nums.length;
  const answer = new Array<number>(n).fill(-1);
  const first: number[] = []; // waiting for their first greater value
  const second: number[] = []; // have seen one greater value, waiting for the second
  const moved: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = nums[i]!;
    while (second.length > 0 && nums[second[second.length - 1]!]! < x) {
      answer[second.pop()!] = x;
    }
    // x is the first greater value for these. Move them to `second`, keeping their order,
    // so `second` stays decreasing from bottom to top.
    while (first.length > 0 && nums[first[first.length - 1]!]! < x) moved.push(first.pop()!);
    while (moved.length > 0) second.push(moved.pop()!);
    first.push(i);
  }
  return answer;
}

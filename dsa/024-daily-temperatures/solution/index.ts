export function dailyTemperatures(temps: number[]): number[] {
  const answer = new Array<number>(temps.length).fill(0);
  // Indices of days still waiting for a warmer day. Their temperatures decrease from bottom to top.
  const waiting: number[] = [];
  for (let i = 0; i < temps.length; i++) {
    const t = temps[i]!;
    while (waiting.length > 0 && temps[waiting[waiting.length - 1]!]! < t) {
      const j = waiting.pop()!;
      answer[j] = i - j;
    }
    waiting.push(i);
  }
  return answer;
}

export class StockSpanner {
  // Pairs of [price, span]. Prices strictly decrease from bottom to top.
  private stack: Array<[number, number]> = [];

  next(price: number): number {
    let span = 1;
    // Any earlier price <= today can never stop a future span, so absorb it.
    while (this.stack.length > 0 && this.stack[this.stack.length - 1]![0] <= price) {
      span += this.stack.pop()![1];
    }
    this.stack.push([price, span]);
    return span;
  }
}

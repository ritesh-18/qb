// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface ReceivedMessage<T> {
  id: string;
  body: T;
  receiptHandle: string;
  receiveCount: number; // L2
  groupId?: string; // L3
}

export interface QueueOptions<T> {
  now?: () => number; // L2
  visibilityTimeoutMs?: number; // L2 (default 30_000)
  maxReceives?: number; // L3
  deadLetterQueue?: MessageQueue<T>; // L3
}

export interface EnqueueOptions {
  delayMs?: number; // L3
  groupId?: string; // L3
}

// L2
export interface QueueStats {
  visible: number;
  inFlight: number;
  delayed: number;
}

export class MessageQueue<T> {
  constructor(options: QueueOptions<T> = {}) {
    throw new Error('TODO: implement MessageQueue');
  }

  enqueue(body: T, options: EnqueueOptions = {}): string {
    throw new Error('TODO');
  }

  receive(maxMessages = 1, options: { visibilityTimeoutMs?: number } = {}): ReceivedMessage<T>[] {
    throw new Error('TODO');
  }

  ack(receiptHandle: string): boolean {
    throw new Error('TODO');
  }

  // L2
  nack(receiptHandle: string): boolean {
    throw new Error('TODO');
  }

  stats(): QueueStats {
    throw new Error('TODO');
  }
}

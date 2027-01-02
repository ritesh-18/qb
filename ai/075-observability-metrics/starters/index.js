// Write your solution here. Keep exported names and signatures.
// L1
export function percentile(values, p) {
    throw new Error('TODO');
}
export class MetricsAggregator {
    // L1
    record(e) {
        throw new Error('TODO');
    }
    models() {
        throw new Error('TODO');
    }
    latencyPercentile(model, p) {
        throw new Error('TODO');
    }
    summary(model) {
        throw new Error('TODO');
    }
    // L2
    ttftPercentile(model, p) {
        throw new Error('TODO');
    }
    tokensPerSecond(model) {
        throw new Error('TODO');
    }
    // L3
    errorRate(model, windowMs, nowMs) {
        throw new Error('TODO');
    }
    burnRate(model, windowMs, nowMs, slo) {
        throw new Error('TODO');
    }
    checkAlert(model, nowMs, cfg) {
        throw new Error('TODO');
    }
}

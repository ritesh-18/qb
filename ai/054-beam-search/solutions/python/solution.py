# L1: greedy decoding takes the argmax token each step (lowest id wins ties) until EOS or maxTokens.
# L2: beam search expands every live beam by every token, keeps the beamWidth best by
#     log-probability, moves EOS-ended beams to a finished pool, and ranks results by
#     logProb / length^alpha.
# L3: stop sequences finish (and are trimmed from) a hypothesis; a diversity penalty lowers
#     a candidate per earlier pick with the same last token; duplicates by visible tokens
#     keep the best; numReturn trims the n-best list.


def _validate(opts):
    max_tokens = opts["maxTokens"]
    if max_tokens != int(max_tokens) or max_tokens < 0:
        raise ValueError("maxTokens must be an integer >= 0")


def _stop_match(tokens, stops):
    """Length of the stop sequence the tokens end with, or 0."""
    for s in stops or []:
        if 0 < len(s) <= len(tokens) and tokens[-len(s):] == list(s):
            return len(s)
    return 0


def _argmax(xs):
    best = 0
    for i in range(1, len(xs)):
        if xs[i] > xs[best]:
            best = i
    return best


def greedy_decode(model, prompt, opts):
    _validate(opts)
    out = []
    for _ in range(int(opts["maxTokens"])):
        nxt = _argmax(model(list(prompt) + out))
        if nxt == opts["eosId"]:
            break
        out.append(nxt)
        cut = _stop_match(out, opts.get("stopSequences"))
        if cut:
            return out[:-cut]
    return out


def beam_search(model, prompt, opts):
    _validate(opts)
    beam_width = opts["beamWidth"]
    eos = opts["eosId"]
    max_tokens = int(opts["maxTokens"])
    alpha = opts.get("lengthPenalty", 1)
    diversity = opts.get("diversityPenalty", 0)
    stops = opts.get("stopSequences")
    num_return = opts.get("numReturn", beam_width)
    if beam_width != int(beam_width) or beam_width < 1:
        raise ValueError("beamWidth must be an integer >= 1")
    if num_return != int(num_return) or not 1 <= num_return <= beam_width:
        raise ValueError("numReturn must be in [1, beamWidth]")

    def hyp(tokens, visible, log_prob, finished):
        length = len(tokens)
        score = log_prob / max(1, length) ** alpha
        return {"tokens": visible, "logProb": log_prob, "length": length, "score": score, "finished": finished}

    done = []
    live = [([], 0.0)]  # (tokens, logProb)
    for _ in range(max_tokens):
        if not live:
            break
        candidates = []
        for tokens, log_prob in live:
            for t, lp in enumerate(model(list(prompt) + tokens)):
                if lp != -math.inf:
                    candidates.append((tokens + [t], log_prob + lp))
        candidates.sort(key=lambda c: (-c[1], c[0]))

        # Greedy pick; with a diversity penalty each pick makes the same last token less attractive.
        picked = []
        used_last = Counter()
        pool = candidates
        while len(picked) < beam_width and pool:
            best_idx, best_adj = 0, -math.inf
            for i, (tokens, log_prob) in enumerate(pool):
                adj = log_prob - diversity * used_last[tokens[-1]]
                if adj > best_adj:  # strict >, so the better-ranked candidate wins ties
                    best_idx, best_adj = i, adj
            chosen = pool.pop(best_idx)
            picked.append(chosen)
            used_last[chosen[0][-1]] += 1

        live = []
        for tokens, log_prob in picked:
            if tokens[-1] == eos:
                done.append(hyp(tokens, tokens[:-1], log_prob, True))
                continue
            cut = _stop_match(tokens, stops)
            if cut:
                done.append(hyp(tokens, tokens[:-cut], log_prob, True))
                continue
            live.append((tokens, log_prob))

    done.extend(hyp(tokens, tokens, log_prob, False) for tokens, log_prob in live)
    done.sort(key=lambda h: (-h["score"], -h["logProb"], h["tokens"]))

    # Different paths can print the same tokens (EOS vs a stop sequence); keep the best one.
    seen = set()
    unique = []
    for h in done:
        key = tuple(h["tokens"])
        if key not in seen:
            seen.add(key)
            unique.append(h)
    return unique[:int(num_return)]

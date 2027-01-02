# L1: one prompt per chunk asking for a JSON array; strip ```json fences, json.loads the reply,
#     keep well-formed items (difficulty defaults to "medium"), cap at perChunk. A chunk whose
#     call fails or whose reply is not a JSON array is recorded in `failures`.
# L2: normalize = lowercase, punctuation -> space, collapse whitespace. Each pair gets the first
#     failing check in a fixed order; grounding = share of answer words found in its own chunk;
#     near-duplicates are found with word-set Jaccard against the pairs already kept.
# L3: stats counts doc x difficulty; balance buckets pairs per doc (first-seen order) and takes
#     easy -> medium -> hard round-robin up to perDoc; build_eval_set chains all three.
import json

DIFFICULTIES = ('easy', 'medium', 'hard')
_FENCE = re.compile(r'^```(?:json)?\s*([\s\S]*?)\s*```$', re.IGNORECASE)


def _is_positive_int(n):
    return isinstance(n, (int, float)) and not isinstance(n, bool) and n >= 1 and float(n).is_integer()


# ---------- L1 ----------

def build_prompt(chunk, n):
    return '\n'.join([
        f'Write {_fmt(n)} question-answer pairs that can be answered using only the passage below.',
        'Reply with a JSON array of objects: {"question": string, "answer": string, '
        '"difficulty": "easy" | "medium" | "hard"}.',
        'Passage:',
        '"""',
        chunk['text'],
        '"""',
    ])


def _fmt(n):
    return str(int(n)) if isinstance(n, float) and n.is_integer() else str(n)


def _strip_fences(raw):
    m = _FENCE.match(raw.strip())
    return m.group(1) if m else raw.strip()


def parse_pairs(raw, chunk):
    try:
        data = json.loads(_strip_fences(raw))
    except ValueError:
        return None
    if not isinstance(data, list):
        return None
    out = []
    for item in data:
        if not isinstance(item, dict):
            continue
        question, answer = item.get('question'), item.get('answer')
        if not isinstance(question, str) or not isinstance(answer, str):
            continue
        if not question.strip() or not answer.strip():
            continue
        difficulty = item.get('difficulty')
        out.append({
            'question': question.strip(),
            'answer': answer.strip(),
            'chunkId': chunk['id'],
            'docId': chunk['docId'],
            'difficulty': difficulty if difficulty in DIFFICULTIES else 'medium',
        })
    return out


async def generate_qa(chunks, llm, opts):
    per_chunk = opts.get('perChunk')
    if not _is_positive_int(per_chunk):
        raise ValueError('perChunk must be a positive integer')
    per_chunk = int(per_chunk)
    pairs, failures = [], []
    for chunk in chunks:
        try:
            parsed = parse_pairs(await llm(build_prompt(chunk, per_chunk)), chunk)
        except Exception:
            parsed = None
        if parsed is None:
            failures.append(chunk['id'])
        else:
            pairs.extend(parsed[:per_chunk])
    return {'pairs': pairs, 'failures': failures}


# ---------- L2 ----------

def normalize_question(text):
    # Letters and digits of any script survive; everything else becomes a space.
    kept = ''.join(ch if ch.isalnum() or ch.isspace() else ' ' for ch in text.lower())
    return ' '.join(kept.split())


def _words(text):
    return normalize_question(text).split()


def jaccard(a, b):
    wa, wb = set(_words(a)), set(_words(b))
    if not wa and not wb:
        return 1
    inter = len(wa & wb)
    return inter / (len(wa) + len(wb) - inter)


def filter_pairs(pairs, chunks, opts=None):
    opts = opts or {}
    min_words = opts.get('minQuestionWords')
    min_words = 4 if min_words is None else min_words
    min_grounding = opts.get('minGrounding')
    min_grounding = 0.5 if min_grounding is None else min_grounding
    dup_threshold = opts.get('dupThreshold')
    dup_threshold = 0.8 if dup_threshold is None else dup_threshold

    chunk_words = {c['id']: set(_words(c['text'])) for c in chunks}
    kept, rejected = [], []

    def reason_for(p):
        if not p['question'].strip().endswith('?'):
            return 'not-a-question'
        if len(_words(p['question'])) < min_words:
            return 'too-short'
        answer = normalize_question(p['answer'])
        if not answer:
            return 'empty-answer'
        # Pad with spaces so "art" does not match inside "start".
        if f' {answer} ' in f" {normalize_question(p['question'])} ":
            return 'answer-in-question'
        source = chunk_words.get(p['chunkId'])
        answer_words = answer.split(' ')
        grounded = sum(w in source for w in answer_words) / len(answer_words) if source is not None else 0
        if grounded < min_grounding:
            return 'ungrounded'
        if any(jaccard(k['question'], p['question']) >= dup_threshold for k in kept):
            return 'duplicate'
        return None

    for p in pairs:
        reason = reason_for(p)
        if reason:
            rejected.append({'pair': p, 'reason': reason})
        else:
            kept.append(p)
    return {'kept': kept, 'rejected': rejected}


# ---------- L3 ----------

def stats(pairs):
    out = {}
    for p in pairs:
        row = out.setdefault(p['docId'], {d: 0 for d in DIFFICULTIES})
        row[p['difficulty']] += 1
    return out


def balance(pairs, opts):
    per_doc = opts.get('perDoc')
    if not _is_positive_int(per_doc):
        raise ValueError('perDoc must be a positive integer')
    by_doc = {}  # dicts keep first-seen order
    for p in pairs:
        by_doc.setdefault(p['docId'], {d: deque() for d in DIFFICULTIES})[p['difficulty']].append(p)
    out = []
    for buckets in by_doc.values():
        taken = 0
        while taken < per_doc and any(buckets.values()):
            for d in DIFFICULTIES:
                if taken >= per_doc:
                    break
                if buckets[d]:
                    out.append(buckets[d].popleft())
                    taken += 1
    return out


async def build_eval_set(chunks, llm, opts):
    generated = await generate_qa(chunks, llm, {'perChunk': opts.get('perChunk')})
    filtered = filter_pairs(generated['pairs'], chunks, opts)
    pairs = balance(filtered['kept'], {'perDoc': opts.get('perDoc')})
    return {'pairs': pairs, 'rejected': filtered['rejected'], 'failures': generated['failures'], 'stats': stats(pairs)}

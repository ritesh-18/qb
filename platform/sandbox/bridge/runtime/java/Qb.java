// Java half of the language bridge: JSON, the request loop, node/handle registries and error mapping.
// Compiled once into the sandbox image. Per-question code (types + dispatch) is generated into QbGlue.java.
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Base class of the provided node classes: the bridge's bookkeeping lives in the node itself. */
abstract class QbNode {
  transient long qbId;
  transient long qbSnap;
  transient boolean qbKnown;
}

/** Raise for invalid input: the tests see a JavaScript RangeError. */
class RangeError extends IllegalArgumentException {
  public RangeError(String m) { super(m); }
}

/** Raise where the TypeScript version throws SyntaxError (parsers). */
class SyntaxError extends RuntimeException {
  public SyntaxError(String m) { super(m); }
}

/** Raise where the TypeScript version throws TypeError (e.g. a value of the wrong kind). */
class TypeError extends RuntimeException {
  public TypeError(String m) { super(m); }
}

/** An error thrown by a JavaScript callback. */
class JsError extends RuntimeException {
  final String kind;
  JsError(String kind, String m) { super(m); this.kind = kind; }
}

public final class Qb {
  /** Implemented by the generated QbGlue. */
  public interface Glue {
    Object call(String name, List<Object> args, Object[] sync) throws Throwable;
    Object construct(String cls, List<Object> args, Object[] sync) throws Throwable;
    Object method(Object self, String name, List<Object> args, Object[] sync) throws Throwable;
    Object callStatic(String cls, String name, List<Object> args, Object[] sync) throws Throwable;
    Object get(Object self, String name) throws Throwable;
    /** node class name of o, or null if o is not a node */
    String nodeClass(Object o);
    Object newNode(String cls);
    /** encoded row of a node's fields, in spec order (refs as ids via Qb.nodeRef) */
    List<Object> nodeRow(Object node);
    void setNodeRow(Object node, List<Object> row);
    List<String> nodeFields(String cls);
    /** user class name of a handle object, or null */
    String handleClass(Object o);
  }

  static Glue G;

  // ── JSON ──────────────────────────────────────────────────────────────────
  static final class P {
    final String s;
    int i;
    P(String s) { this.s = s; }
    void ws() { while (i < s.length()) { char c = s.charAt(i); if (c == ' ' || c == '\n' || c == '\r' || c == '\t') i++; else break; } }
    Object val() {
      ws();
      char c = s.charAt(i);
      switch (c) {
        case '{': {
          i++;
          LinkedHashMap<String, Object> m = new LinkedHashMap<>();
          ws();
          if (s.charAt(i) == '}') { i++; return m; }
          for (;;) {
            ws();
            String k = str();
            ws();
            i++; // :
            m.put(k, val());
            ws();
            if (s.charAt(i) == ',') { i++; continue; }
            i++; // }
            return m;
          }
        }
        case '[': {
          i++;
          ArrayList<Object> a = new ArrayList<>();
          ws();
          if (s.charAt(i) == ']') { i++; return a; }
          for (;;) {
            a.add(val());
            ws();
            if (s.charAt(i) == ',') { i++; continue; }
            i++;
            return a;
          }
        }
        case '"': return str();
        case 't': i += 4; return Boolean.TRUE;
        case 'f': i += 5; return Boolean.FALSE;
        case 'n': i += 4; return null;
        default: return num();
      }
    }
    String str() {
      i++;
      StringBuilder b = null;
      int start = i;
      for (;;) {
        char c = s.charAt(i);
        if (c == '"') {
          String r = b == null ? s.substring(start, i) : b.append(s, start, i).toString();
          i++;
          return r;
        }
        if (c == '\\') {
          if (b == null) b = new StringBuilder();
          b.append(s, start, i);
          char e = s.charAt(i + 1);
          switch (e) {
            case 'n': b.append('\n'); break;
            case 't': b.append('\t'); break;
            case 'r': b.append('\r'); break;
            case 'b': b.append('\b'); break;
            case 'f': b.append('\f'); break;
            case 'u': b.append((char) Integer.parseInt(s.substring(i + 2, i + 6), 16)); i += 4; break;
            default: b.append(e);
          }
          i += 2;
          start = i;
        } else i++;
      }
    }
    Object num() {
      int st = i;
      boolean frac = false;
      while (i < s.length()) {
        char c = s.charAt(i);
        if ((c >= '0' && c <= '9') || c == '-' || c == '+') i++;
        else if (c == '.' || c == 'e' || c == 'E') { frac = true; i++; }
        else break;
      }
      String t = s.substring(st, i);
      if (!frac) {
        try { return Long.parseLong(t); } catch (NumberFormatException ex) { return Double.parseDouble(t); }
      }
      return Double.parseDouble(t);
    }
  }

  static Object parse(String s) { return new P(s).val(); }

  static void write(StringBuilder b, Object v) {
    if (v == null) b.append("null");
    else if (v instanceof String) str(b, (String) v);
    else if (v instanceof Boolean) b.append(((Boolean) v) ? "true" : "false");
    else if (v instanceof Integer || v instanceof Long || v instanceof Short || v instanceof Byte) b.append(((Number) v).longValue());
    else if (v instanceof Double || v instanceof Float) {
      double d = ((Number) v).doubleValue();
      if (Double.isNaN(d)) b.append("{\"$num\":\"NaN\"}");
      else if (Double.isInfinite(d)) b.append(d > 0 ? "{\"$num\":\"Infinity\"}" : "{\"$num\":\"-Infinity\"}");
      else if (d == Math.rint(d) && Math.abs(d) < 1e15) b.append((long) d);
      else b.append(d);
    } else if (v instanceof Character) str(b, String.valueOf(v));
    else if (v instanceof Map) {
      b.append('{');
      boolean first = true;
      for (Map.Entry<?, ?> e : ((Map<?, ?>) v).entrySet()) {
        if (!first) b.append(',');
        first = false;
        str(b, String.valueOf(e.getKey()));
        b.append(':');
        write(b, e.getValue());
      }
      b.append('}');
    } else if (v instanceof List) {
      b.append('[');
      List<?> l = (List<?>) v;
      for (int k = 0; k < l.size(); k++) {
        if (k > 0) b.append(',');
        write(b, l.get(k));
      }
      b.append(']');
    } else str(b, v.toString());
  }

  static void str(StringBuilder b, String s) {
    b.append('"');
    for (int k = 0; k < s.length(); k++) {
      char c = s.charAt(k);
      switch (c) {
        case '"': b.append("\\\""); break;
        case '\\': b.append("\\\\"); break;
        case '\n': b.append("\\n"); break;
        case '\r': b.append("\\r"); break;
        case '\t': b.append("\\t"); break;
        default:
          if (c < 0x20) b.append(String.format("\\u%04x", (int) c));
          else b.append(c);
      }
    }
    b.append('"');
  }

  // ── registries ────────────────────────────────────────────────────────────
  static final HashMap<Long, Object> nodesById = new HashMap<>();
  static long nextNode = -1;
  static final HashMap<Long, Object> handles = new HashMap<>();
  static final IdentityHashMap<Object, Long> handleIds = new IdentityHashMap<>();
  static long nextHandle = 1;

  static long rowHash(List<Object> row) {
    long h = 1125899906842597L;
    for (Object x : row) h = 31 * h + deepHash(x);
    return h;
  }
  static long deepHash(Object x) {
    if (x == null) return 0x9E3779B97F4A7C15L;
    if (x instanceof Number) {
      double d = ((Number) x).doubleValue();
      return d == Math.rint(d) && Math.abs(d) < 9e18 ? ((Number) x).longValue() * 0x9E3779B97F4A7C15L : Double.doubleToLongBits(d);
    }
    if (x instanceof List) {
      long h = 7;
      for (Object e : (List<?>) x) h = 1000003 * h + deepHash(e);
      return h;
    }
    return x.hashCode() * 0xC2B2AE3D27D4EB4FL;
  }

  /** Per-response encoder state: nodes reached while encoding go into column groups. */
  static final class Enc {
    final LinkedHashMap<String, LinkedHashMap<String, Object>> groups = new LinkedHashMap<>();
    final HashSet<Long> visited = new HashSet<>();
    final ArrayDeque<Object> pending = new ArrayDeque<>();

    long node(Object o) {
      QbNode n = (QbNode) o;
      if (n.qbId == 0) {
        n.qbId = nextNode--;
        nodesById.put(n.qbId, n);
      }
      // a call that doesn't change its nodes: anything the tests already have is unchanged
      if (!deep && n.qbKnown) return n.qbId;
      if (visited.add(n.qbId)) pending.push(o);
      return n.qbId;
    }

    List<Object> flush() {
      while (!pending.isEmpty()) {
        Object o = pending.pop();
        QbNode n = (QbNode) o;
        long id = n.qbId;
        String cls = G.nodeClass(o);
        List<Object> row = G.nodeRow(o);
        long rh = rowHash(row);
        if (n.qbKnown && n.qbSnap == rh) continue;
        n.qbSnap = rh;
        n.qbKnown = true;
        LinkedHashMap<String, Object> g = groups.get(cls);
        List<String> fields = G.nodeFields(cls);
        if (g == null) {
          g = new LinkedHashMap<>();
          g.put("cls", cls);
          g.put("ids", new ArrayList<Object>());
          LinkedHashMap<String, Object> cols = new LinkedHashMap<>();
          for (String f : fields) cols.put(f, new ArrayList<Object>());
          g.put("cols", cols);
          groups.put(cls, g);
        }
        @SuppressWarnings("unchecked") List<Object> ids = (List<Object>) g.get("ids");
        ids.add(id);
        @SuppressWarnings("unchecked") Map<String, List<Object>> cols = (Map<String, List<Object>>) g.get("cols");
        for (int k = 0; k < fields.size(); k++) cols.get(fields.get(k)).add(row.get(k));
      }
      return new ArrayList<>(groups.values());
    }
  }

  static Enc E = new Enc();
  /** true while handling a call that may change the nodes it was given (walk them all afterwards) */
  public static boolean deep = true;

  /** Encodes a node reference for a value position. */
  public static Object nodeVal(Object n) {
    if (n == null) return null;
    LinkedHashMap<String, Object> m = new LinkedHashMap<>();
    m.put("$n", E.node(n));
    return m;
  }

  /** Node id for a ref column (null stays null). */
  public static Object nodeRef(Object n) { return n == null ? null : (Object) E.node(n); }

  public static Object handleVal(Object o, String cls) {
    if (o == null) return null;
    Long h = handleIds.get(o);
    if (h == null) {
      h = nextHandle++;
      handleIds.put(o, h);
      handles.put(h, o);
    }
    LinkedHashMap<String, Object> m = new LinkedHashMap<>();
    m.put("$h", h);
    m.put("cls", cls);
    return m;
  }

  @SuppressWarnings("unchecked")
  public static Object nodeOf(Object v) {
    if (v == null) return null;
    if (v instanceof Long) return nodesById.get(v);
    Object id = ((Map<String, Object>) v).get("$n");
    return nodesById.get(((Number) id).longValue());
  }

  @SuppressWarnings("unchecked")
  public static Object handleOf(Object v) {
    if (v == null) return null;
    Object id = ((Map<String, Object>) v).get("$h");
    return handles.get(((Number) id).longValue());
  }

  @SuppressWarnings("unchecked")
  static void applyNodes(Object groupsObj) {
    if (!(groupsObj instanceof List)) return;
    List<Object> groups = (List<Object>) groupsObj;
    for (Object go : groups) {
      Map<String, Object> g = (Map<String, Object>) go;
      String cls = (String) g.get("cls");
      for (Object ido : (List<Object>) g.get("ids")) {
        long id = ((Number) ido).longValue();
        if (!nodesById.containsKey(id)) {
          QbNode n = (QbNode) G.newNode(cls);
          n.qbId = id;
          nodesById.put(id, n);
        }
      }
    }
    for (Object go : groups) {
      Map<String, Object> g = (Map<String, Object>) go;
      String cls = (String) g.get("cls");
      List<Object> ids = (List<Object>) g.get("ids");
      Map<String, Object> cols = (Map<String, Object>) g.get("cols");
      List<String> fields = G.nodeFields(cls);
      for (int k = 0; k < ids.size(); k++) {
        long id = ((Number) ids.get(k)).longValue();
        ArrayList<Object> row = new ArrayList<>(fields.size());
        for (String f : fields) {
          List<Object> col = (List<Object>) cols.get(f);
          row.add(col == null ? null : normalize(col.get(k)));
        }
        QbNode n = (QbNode) nodesById.get(id);
        G.setNodeRow(n, row);
        n.qbSnap = rowHash(row);
        n.qbKnown = true;
      }
    }
  }

  /** JSON numbers come back as Long or Double; node ids inside rows are Long. Keep rows comparable. */
  static Object normalize(Object v) {
    if (v instanceof Integer) return ((Integer) v).longValue();
    if (v instanceof List) {
      @SuppressWarnings("unchecked") List<Object> l = (List<Object>) v;
      ArrayList<Object> o = new ArrayList<>(l.size());
      for (Object x : l) o.add(normalize(x));
      return o;
    }
    return v;
  }


  // ── large arrays sent once, then by id ─────────────────────────────────────
  static final HashMap<Long, Object> arrays = new HashMap<>();
  @SuppressWarnings("unchecked")
  public static boolean isArrRef(Object v) { return v instanceof Map && ((Map<String, Object>) v).containsKey("$a"); }
  @SuppressWarnings("unchecked")
  public static boolean isArrSet(Object v) { return v instanceof Map && ((Map<String, Object>) v).containsKey("$aset"); }
  @SuppressWarnings("unchecked")
  public static Object arrGet(Object v) { return arrays.get(((Number) ((Map<String, Object>) v).get("$a")).longValue()); }
  @SuppressWarnings("unchecked")
  public static Object arrInner(Object v) { return ((Map<String, Object>) v).get("v"); }
  @SuppressWarnings("unchecked")
  public static <T> T arrPut(Object v, T decoded) { arrays.put(((Number) ((Map<String, Object>) v).get("$aset")).longValue(), decoded); return decoded; }

  // ── helpers used by the generated converters ─────────────────────────────
  @SuppressWarnings("unchecked")
  public static boolean isUndef(Object v) { return v instanceof Map && ((Map<String, Object>) v).containsKey("$undef"); }
  /** true when argument i was passed (and is not undefined) */
  public static boolean has(List<Object> a, int i) { return i < a.size() && !isUndef(a.get(i)); }
  @SuppressWarnings("unchecked")
  public static double num(Object v) {
    if (v instanceof Number) return ((Number) v).doubleValue();
    if (v instanceof Map) {
      Object n = ((Map<String, Object>) v).get("$num");
      if ("NaN".equals(n)) return Double.NaN;
      if ("Infinity".equals(n)) return Double.POSITIVE_INFINITY;
      if ("-Infinity".equals(n)) return Double.NEGATIVE_INFINITY;
    }
    if (v == null) return 0;
    throw new JsError("TypeError", "expected a number, got " + v);
  }
  /** int parameter: non-integers and out-of-range values are a RangeError, like the TypeScript validation. */
  /** For a parameter whose TypeScript default is Infinity: Infinity means "no limit". */
  public static int toIntInf(Object v) {
    if (isInf(v) != 0) return isInf(v) > 0 ? Integer.MAX_VALUE : Integer.MIN_VALUE;
    return toInt(v);
  }
  public static long toLongInf(Object v) {
    if (isInf(v) != 0) return isInf(v) > 0 ? Long.MAX_VALUE : Long.MIN_VALUE;
    return toLong(v);
  }
  public static int toInt(Object v) {
    if (v instanceof Long) {
      long l = (Long) v;
      if (l < Integer.MIN_VALUE || l > Integer.MAX_VALUE) throw new RangeError("expected a 32-bit integer, got " + l);
      return (int) l;
    }
    double d = num(v);
    if (d != Math.rint(d) || Double.isInfinite(d)) throw new RangeError("expected an integer, got " + (Double.isNaN(d) ? "NaN" : String.valueOf(d)));
    if (d < Integer.MIN_VALUE || d > Integer.MAX_VALUE) throw new RangeError("expected a 32-bit integer, got " + d);
    return (int) d;
  }
  @SuppressWarnings("unchecked")
  static int isInf(Object v) {
    if (!(v instanceof Map)) return 0;
    Object n = ((Map<String, Object>) v).get("$num");
    return "Infinity".equals(n) ? 1 : "-Infinity".equals(n) ? -1 : 0;
  }
  public static long toLong(Object v) {
    if (v instanceof Long) return (Long) v;
    double d = num(v);
    if (d != Math.rint(d) || Double.isInfinite(d)) throw new RangeError("expected an integer, got " + (Double.isNaN(d) ? "NaN" : String.valueOf(d)));
    return (long) d;
  }
  public static boolean bool(Object v) {
    if (v instanceof Boolean) return (Boolean) v;
    if (v instanceof Number) return ((Number) v).doubleValue() != 0;
    return v != null;
  }
  public interface Fn { Object apply(Object v); }
  @SuppressWarnings("unchecked")
  public static <T> List<T> listOf(Object v, Fn f) {
    if (v == null || isUndef(v)) return null;
    if (isArrRef(v)) return (List<T>) arrGet(v);
    if (isArrSet(v)) return arrPut(v, listOf(arrInner(v), f));
    List<Object> l = (List<Object>) v;
    ArrayList<T> o = new ArrayList<>(l.size());
    for (Object x : l) o.add((T) f.apply(x));
    return o;
  }
  public static Object encList(List<?> x, Fn f) {
    if (x == null) return null;
    ArrayList<Object> o = new ArrayList<>(x.size());
    for (Object e : x) o.add(f.apply(e));
    return o;
  }
  @SuppressWarnings("unchecked")
  public static <K, V> Map<K, V> mapOf(Object v, Fn fk, Fn fv) {
    if (v == null || isUndef(v)) return null;
    HashMap<K, V> m = new HashMap<>();
    Map<String, Object> o = (Map<String, Object>) v;
    if (o.containsKey("$map")) {
      for (Object e : (List<Object>) o.get("$map")) {
        List<Object> kv = (List<Object>) e;
        m.put((K) fk.apply(kv.get(0)), (V) fv.apply(kv.get(1)));
      }
    } else for (Map.Entry<String, Object> e : o.entrySet()) m.put((K) fk.apply(e.getKey()), (V) fv.apply(e.getValue()));
    return m;
  }
  public static Object encMap(Map<?, ?> x, Fn fk, Fn fv) {
    if (x == null) return null;
    ArrayList<Object> l = new ArrayList<>(x.size());
    for (Map.Entry<?, ?> e : x.entrySet()) l.add(Arrays.asList(fk.apply(e.getKey()), fv.apply(e.getValue())));
    LinkedHashMap<String, Object> m = new LinkedHashMap<>();
    m.put("$map", l);
    return m;
  }
  @SuppressWarnings("unchecked")
  public static <V> Map<String, V> recOf(Object v, Fn fv) {
    if (v == null || isUndef(v)) return null;
    LinkedHashMap<String, V> m = new LinkedHashMap<>();
    Map<String, Object> o = (Map<String, Object>) v;
    if (o.containsKey("$map")) {
      for (Object e : (List<Object>) o.get("$map")) {
        List<Object> kv = (List<Object>) e;
        m.put(String.valueOf(kv.get(0)), (V) fv.apply(kv.get(1)));
      }
    } else for (Map.Entry<String, Object> e : o.entrySet()) m.put(e.getKey(), (V) fv.apply(e.getValue()));
    return m;
  }
  public static Object encRec(Map<String, ?> x, Fn fv) {
    if (x == null) return null;
    LinkedHashMap<String, Object> m = new LinkedHashMap<>();
    for (Map.Entry<String, ?> e : x.entrySet()) m.put(e.getKey(), fv.apply(e.getValue()));
    return m;
  }
  @SuppressWarnings("unchecked")
  public static <T> Set<T> setOf(Object v, Fn f) {
    if (v == null || isUndef(v)) return null;
    Object l = v instanceof Map ? ((Map<String, Object>) v).get("$set") : v;
    HashSet<T> s = new HashSet<>();
    for (Object x : (List<Object>) l) s.add((T) f.apply(x));
    return s;
  }
  public static Object encSet(Set<?> x, Fn f) {
    if (x == null) return null;
    ArrayList<Object> l = new ArrayList<>(x.size());
    for (Object e : x) l.add(f.apply(e));
    LinkedHashMap<String, Object> m = new LinkedHashMap<>();
    m.put("$set", l);
    return m;
  }
  @SuppressWarnings("unchecked")
  public static Object[] anyArr(Object v) {
    if (v == null || isUndef(v)) return null;
    List<Object> l = (List<Object>) v;
    Object[] a = new Object[l.size()];
    for (int i = 0; i < a.length; i++) {
      Object x = l.get(i);
      a[i] = x instanceof Long && (Long) x == ((Long) x).intValue() ? (Object) ((Long) x).intValue() : x;
    }
    return a;
  }
  public static Object any(Object x) {
    if (x == null || x instanceof String || x instanceof Boolean) return x;
    if (x instanceof Number) return x instanceof Double || x instanceof Float ? (Object) ((Number) x).doubleValue() : (Object) ((Number) x).longValue();
    if (x instanceof Object[]) {
      ArrayList<Object> l = new ArrayList<>();
      for (Object e : (Object[]) x) l.add(any(e));
      return l;
    }
    if (x instanceof int[]) { ArrayList<Object> l = new ArrayList<>(); for (int e : (int[]) x) l.add((long) e); return l; }
    if (x instanceof long[]) { ArrayList<Object> l = new ArrayList<>(); for (long e : (long[]) x) l.add(e); return l; }
    if (x instanceof double[]) { ArrayList<Object> l = new ArrayList<>(); for (double e : (double[]) x) l.add(e); return l; }
    if (x instanceof List) { ArrayList<Object> l = new ArrayList<>(); for (Object e : (List<?>) x) l.add(any(e)); return l; }
    if (G != null && G.nodeClass(x) != null) return nodeVal(x);
    return x.toString();
  }

  // ── callbacks are not supported in Java: the spec marks those exports unsupported ──

  // ── timing + watchdog ────────────────────────────────────────────────────
  static volatile long deadline = 0;
  static long userNs = 0;
  static long t0 = 0;
  static long limitNs = 10_000_000_000L;

  public static void begin() {
    t0 = System.nanoTime();
    deadline = t0 + limitNs;
  }

  public static void end() {
    userNs += System.nanoTime() - t0;
    deadline = 0;
  }

  // ── errors ────────────────────────────────────────────────────────────────
  static String kindOf(Throwable t) {
    if (t instanceof JsError) return ((JsError) t).kind;
    if (t instanceof SyntaxError) return "SyntaxError";
    if (t instanceof TypeError) return "TypeError";
    if (t instanceof IllegalArgumentException || t instanceof IndexOutOfBoundsException || t instanceof ArithmeticException || t instanceof NoSuchElementException) return "RangeError";
    if (t instanceof ClassCastException) return "TypeError";
    if (t instanceof IllegalStateException) return "Error";
    return "Error";
  }

  static String messageOf(Throwable t) {
    if (t instanceof StackOverflowError) return "StackOverflowError: recursion too deep (use an iterative approach or an explicit stack)";
    if (t instanceof OutOfMemoryError) return "OutOfMemoryError: your program used too much memory";
    String m = t.getMessage();
    String k = kindOf(t);
    if (k.equals("Error") && !(t instanceof JsError)) return t.getClass().getSimpleName() + (m == null ? "" : ": " + m);
    return m == null ? t.getClass().getSimpleName() : m;
  }

  static String traceOf(Throwable t) {
    StringBuilder b = new StringBuilder();
    int n = 0;
    for (StackTraceElement e : t.getStackTrace()) {
      if (e.getFileName() == null || e.getFileName().startsWith("Qb")) continue;
      b.append("  at ").append(e.getClassName()).append('.').append(e.getMethodName()).append(" (").append(e.getFileName()).append(':').append(e.getLineNumber()).append(")\n");
      if (++n >= 6) break;
    }
    return b.toString().trim();
  }

  // ── main loop ─────────────────────────────────────────────────────────────
  static BufferedReader in;
  static OutputStream out;

  static void send(Map<String, Object> msg) throws IOException {
    StringBuilder b = new StringBuilder(64);
    write(b, msg);
    b.append('\n');
    out.write(b.toString().getBytes(StandardCharsets.UTF_8));
    out.flush();
  }

  @SuppressWarnings("unchecked")
  static Map<String, Object> handle(Map<String, Object> req) {
    String op = (String) req.get("op");
    E = new Enc();
    deep = true;
    userNs = 0;
    LinkedHashMap<String, Object> res = new LinkedHashMap<>();
    try {
      applyNodes(req.get("nodes"));
      List<Object> args = req.get("args") instanceof List ? (List<Object>) req.get("args") : new ArrayList<>();
      Object[] sync = new Object[args.size()];
      Object value;
      switch (op) {
        case "call": value = G.call((String) req.get("name"), args, sync); break;
        case "new": value = G.construct((String) req.get("cls"), args, sync); break;
        case "method": {
          Object self = handles.get(((Number) req.get("h")).longValue());
          value = G.method(self, (String) req.get("name"), args, sync);
          break;
        }
        case "static": value = G.callStatic((String) req.get("cls"), (String) req.get("name"), args, sync); break;
        case "get": {
          Object self = handles.get(((Number) req.get("h")).longValue());
          value = G.get(self, (String) req.get("name"));
          break;
        }
        case "noop": value = null; break;
        case "free": {
          for (Object ido : (List<Object>) req.get("ids")) {
            long id = ((Number) ido).longValue();
            Object n = nodesById.remove(id);
            if (n != null) { ((QbNode) n).qbKnown = false; ((QbNode) n).qbId = 0; }
          }
          value = null;
          break;
        }
        default: throw new JsError("Error", "bridge: unsupported operation " + op);
      }
      res.put("ok", Boolean.TRUE);
      res.put("value", value);
      boolean any = false;
      ArrayList<Object> s = new ArrayList<>(sync.length);
      for (Object x : sync) { s.add(x); if (x != null) any = true; }
      if (any) res.put("sync", s);
    } catch (Throwable t) {
      deadline = 0;
      res.clear();
      res.put("ok", Boolean.FALSE);
      LinkedHashMap<String, Object> err = new LinkedHashMap<>();
      err.put("kind", kindOf(t));
      err.put("message", messageOf(t));
      err.put("trace", traceOf(t));
      res.put("error", err);
    }
    List<Object> nodes = E.flush();
    if (!nodes.isEmpty()) res.put("nodes", nodes);
    res.put("ms", userNs / 1e6);
    return res;
  }

  @SuppressWarnings("unchecked")
  static void serve() throws Exception {
    G = (Glue) Class.forName("QbGlue").getDeclaredConstructor().newInstance();
    in = new BufferedReader(new InputStreamReader(new FileInputStream(System.getenv("QB_REQ")), StandardCharsets.UTF_8), 1 << 16);
    out = new BufferedOutputStream(new FileOutputStream(System.getenv("QB_RES")), 1 << 16);
    LinkedHashMap<String, Object> hello = new LinkedHashMap<>();
    hello.put("ready", 1L);
    send(hello);
    double deferredMs = 0;
    Map<String, Object> deferredErr = null;
    String line;
    while ((line = in.readLine()) != null) {
      Map<String, Object> req;
      Map<String, Object> res;
      try {
        req = (Map<String, Object>) parse(line);
        res = handle(req);
      } catch (Throwable t) {
        req = new HashMap<>();
        res = new LinkedHashMap<>();
        res.put("ok", Boolean.FALSE);
        LinkedHashMap<String, Object> err = new LinkedHashMap<>();
        err.put("kind", "Error");
        err.put("message", "bridge error: " + t);
        res.put("error", err);
        res.put("ms", 0.0);
      }
      System.out.flush();
      if (Boolean.TRUE.equals(req.get("noreply"))) {
        deferredMs += ((Number) res.getOrDefault("ms", 0.0)).doubleValue();
        if (!Boolean.TRUE.equals(res.get("ok")) && deferredErr == null) {
          deferredErr = new LinkedHashMap<>((Map<String, Object>) res.get("error"));
          deferredErr.put("name", req.get("name"));
        }
        continue;
      }
      if (deferredMs > 0) {
        res.put("ms", ((Number) res.get("ms")).doubleValue() + deferredMs);
        deferredMs = 0;
      }
      if (deferredErr != null) {
        LinkedHashMap<String, Object> r2 = new LinkedHashMap<>();
        r2.put("ok", Boolean.FALSE);
        r2.put("deferredError", deferredErr);
        r2.put("ms", res.get("ms"));
        res = r2;
        deferredErr = null;
      }
      send(res);
    }
  }

  public static void main(String[] a) throws Exception {
    String lim = System.getenv("QB_CALL_TIMEOUT_MS");
    if (lim != null) limitNs = Long.parseLong(lim) * 1_000_000L;
    Thread dog = new Thread(() -> {
      for (;;) {
        try { Thread.sleep(50); } catch (InterruptedException e) { return; }
        long d = deadline;
        if (d != 0 && System.nanoTime() > d) {
          System.out.flush();
          Runtime.getRuntime().halt(124);
        }
      }
    });
    dog.setDaemon(true);
    dog.start();
    Throwable[] fail = new Throwable[1];
    Thread t = new Thread(null, () -> {
      try { serve(); } catch (Throwable e) { fail[0] = e; }
    }, "main", 1L << 30);
    t.start();
    t.join();
    System.out.flush();
    if (fail[0] != null) {
      fail[0].printStackTrace();
      Runtime.getRuntime().halt(1);
    }
    Runtime.getRuntime().halt(0);
  }
}

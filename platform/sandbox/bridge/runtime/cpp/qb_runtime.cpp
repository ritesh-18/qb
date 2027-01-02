// libqb: the compiled-once half of the C++ language bridge (see qb_runtime.hpp and ../client.mjs).
// JSON, node/handle registries with change tracking, error mapping, per-call time limit and the request loop.
#include "qb_runtime.hpp"

#include <pthread.h>
#include <unistd.h>

namespace qb {

// ── JSON ─────────────────────────────────────────────────────────────────────
static const Val NULL_VAL;

bool Val::contains(const std::string& k) const {
  if (t != Obj) return false;
  for (auto& kv : o)
    if (kv.first == k) return true;
  return false;
}
const Val& Val::operator[](const std::string& k) const {
  if (t == Obj)
    for (auto& kv : o)
      if (kv.first == k) return kv.second;
  return NULL_VAL;
}
Val& Val::operator[](const std::string& k) {
  if (t != Obj) {
    t = Obj;
    o.clear();
  }
  for (auto& kv : o)
    if (kv.first == k) return kv.second;
  o.emplace_back(k, Val());
  return o.back().second;
}
const Val& Val::at(const std::string& k) const {
  if (t == Obj)
    for (auto& kv : o)
      if (kv.first == k) return kv.second;
  throw JsError("Error", "bridge: missing field " + k);
}
bool Val::operator==(const Val& x) const {
  if (t != x.t) {
    if (is_number() && x.is_number()) return get<double>() == x.get<double>();
    return false;
  }
  switch (t) {
    case Null: return true;
    case Bool: return b == x.b;
    case Int: return i == x.i;
    case Dbl: return d == x.d;
    case Str: return s == x.s;
    case Arr: return a == x.a;
    case Obj: return o == x.o;
  }
  return false;
}

static void writeStr(std::string& out, const std::string& s) {
  out.push_back('"');
  for (unsigned char c : s) {
    switch (c) {
      case '"': out += "\\\""; break;
      case '\\': out += "\\\\"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      case '\b': out += "\\b"; break;
      case '\f': out += "\\f"; break;
      default:
        if (c < 0x20) {
          char buf[8];
          snprintf(buf, sizeof buf, "\\u%04x", c);
          out += buf;
        } else out.push_back((char)c);
    }
  }
  out.push_back('"');
}
static void write(std::string& out, const Val& v) {
  switch (v.t) {
    case Val::Null: out += "null"; break;
    case Val::Bool: out += v.b ? "true" : "false"; break;
    case Val::Int: out += std::to_string(v.i); break;
    case Val::Dbl: {
      if (std::isnan(v.d)) out += "{\"$num\":\"NaN\"}";
      else if (std::isinf(v.d)) out += v.d > 0 ? "{\"$num\":\"Infinity\"}" : "{\"$num\":\"-Infinity\"}";
      else {
        char buf[40];
        snprintf(buf, sizeof buf, "%.17g", v.d);
        out += buf;
      }
      break;
    }
    case Val::Str: writeStr(out, v.s); break;
    case Val::Arr: {
      out.push_back('[');
      for (size_t k = 0; k < v.a.size(); k++) {
        if (k) out.push_back(',');
        write(out, v.a[k]);
      }
      out.push_back(']');
      break;
    }
    case Val::Obj: {
      out.push_back('{');
      for (size_t k = 0; k < v.o.size(); k++) {
        if (k) out.push_back(',');
        writeStr(out, v.o[k].first);
        out.push_back(':');
        write(out, v.o[k].second);
      }
      out.push_back('}');
      break;
    }
  }
}
std::string Val::dump() const {
  std::string out;
  write(out, *this);
  return out;
}

namespace {
struct Parser {
  const char* p;
  const char* e;
  void ws() {
    while (p < e && (*p == ' ' || *p == '\n' || *p == '\r' || *p == '\t')) p++;
  }
  static void utf8(std::string& out, unsigned cp) {
    if (cp < 0x80) out.push_back((char)cp);
    else if (cp < 0x800) {
      out.push_back((char)(0xC0 | (cp >> 6)));
      out.push_back((char)(0x80 | (cp & 0x3F)));
    } else if (cp < 0x10000) {
      out.push_back((char)(0xE0 | (cp >> 12)));
      out.push_back((char)(0x80 | ((cp >> 6) & 0x3F)));
      out.push_back((char)(0x80 | (cp & 0x3F)));
    } else {
      out.push_back((char)(0xF0 | (cp >> 18)));
      out.push_back((char)(0x80 | ((cp >> 12) & 0x3F)));
      out.push_back((char)(0x80 | ((cp >> 6) & 0x3F)));
      out.push_back((char)(0x80 | (cp & 0x3F)));
    }
  }
  unsigned hex4() {
    unsigned v = 0;
    for (int k = 0; k < 4; k++) {
      char c = *p++;
      v = v * 16 + (c >= '0' && c <= '9' ? c - '0' : (c | 32) - 'a' + 10);
    }
    return v;
  }
  std::string str() {
    p++;  // "
    std::string out;
    while (p < e && *p != '"') {
      if (*p == '\\') {
        p++;
        char c = *p++;
        switch (c) {
          case 'n': out.push_back('\n'); break;
          case 't': out.push_back('\t'); break;
          case 'r': out.push_back('\r'); break;
          case 'b': out.push_back('\b'); break;
          case 'f': out.push_back('\f'); break;
          case 'u': {
            unsigned cp = hex4();
            if (cp >= 0xD800 && cp <= 0xDBFF && p + 6 <= e && p[0] == '\\' && p[1] == 'u') {
              const char* save = p;
              p += 2;
              unsigned lo = hex4();
              if (lo >= 0xDC00 && lo <= 0xDFFF) cp = 0x10000 + ((cp - 0xD800) << 10) + (lo - 0xDC00);
              else p = save;
            }
            utf8(out, cp);
            break;
          }
          default: out.push_back(c);
        }
      } else out.push_back(*p++);
    }
    p++;  // "
    return out;
  }
  Val val() {
    ws();
    char c = *p;
    if (c == '{') {
      p++;
      Val v = Val::object();
      ws();
      if (*p == '}') {
        p++;
        return v;
      }
      for (;;) {
        ws();
        std::string k = str();
        ws();
        p++;  // :
        v.o.emplace_back(std::move(k), val());
        ws();
        if (*p == ',') {
          p++;
          continue;
        }
        p++;  // }
        return v;
      }
    }
    if (c == '[') {
      p++;
      Val v = Val::array();
      ws();
      if (*p == ']') {
        p++;
        return v;
      }
      for (;;) {
        v.a.push_back(val());
        ws();
        if (*p == ',') {
          p++;
          continue;
        }
        p++;
        return v;
      }
    }
    if (c == '"') return Val(str());
    if (c == 't') {
      p += 4;
      return Val(true);
    }
    if (c == 'f') {
      p += 5;
      return Val(false);
    }
    if (c == 'n') {
      p += 4;
      return Val();
    }
    const char* st = p;
    bool frac = false;
    while (p < e && (isdigit((unsigned char)*p) || *p == '-' || *p == '+' || *p == '.' || *p == 'e' || *p == 'E')) {
      if (*p == '.' || *p == 'e' || *p == 'E') frac = true;
      p++;
    }
    std::string num(st, p);
    if (!frac) {
      errno = 0;
      long long v = strtoll(num.c_str(), nullptr, 10);
      if (errno == 0) return Val(v);
    }
    return Val(strtod(num.c_str(), nullptr));
  }
};
}  // namespace

Val Val::parse(const std::string& text) {
  Parser ps{text.data(), text.data() + text.size()};
  return ps.val();
}

static uint64_t hashVal(const Val& v) {
  uint64_t h;
  switch (v.t) {
    case Val::Null: return 0x9E3779B97F4A7C15ULL;
    case Val::Bool: return v.b ? 0xA5A5A5A5ULL : 0x5A5A5A5AULL;
    case Val::Int: return (uint64_t)v.i * 0x9E3779B97F4A7C15ULL;
    case Val::Dbl: {
      if (v.d == std::rint(v.d) && std::fabs(v.d) < 9e18) return (uint64_t)(long long)v.d * 0x9E3779B97F4A7C15ULL;
      uint64_t bits;
      memcpy(&bits, &v.d, sizeof bits);
      return bits;
    }
    case Val::Str: return std::hash<std::string>{}(v.s) * 0xC2B2AE3D27D4EB4FULL;
    case Val::Arr:
      h = 7;
      for (auto& x : v.a) h = h * 1000003ULL + hashVal(x);
      return h;
    case Val::Obj:
      h = 11;
      for (auto& kv : v.o) h = h * 1000003ULL + std::hash<std::string>{}(kv.first) + hashVal(kv.second);
      return h;
  }
  return 0;
}
static uint64_t rowHash(const std::vector<Val>& row) {
  uint64_t h = 1469598103934665603ULL;
  for (auto& x : row) h = (h ^ hashVal(x)) * 1099511628211ULL;
  return h;
}

// ── registries ────────────────────────────────────────────────────────────────
struct NodeRec {
  std::string cls;
  void* ptr;
  uint64_t snap = 0;  // hash of the row both sides last saw
  bool known = false;  // the tests have this node
};
static std::unordered_map<long long, NodeRec> nodesById;
static std::unordered_map<const void*, long long> nodeIds;
static long long nextNode = -1;
static std::unordered_map<long long, std::pair<std::string, void*>> handles;
static std::unordered_map<const void*, long long> handleIds;
static long long nextHandle = 1;
bool deep = true;
std::unordered_map<long long, std::shared_ptr<void>> arrays;

namespace {
struct Group {
  std::vector<Val> ids;
  std::vector<std::vector<Val>> cols;
};
struct Enc {
  std::map<std::string, Group> groups;
  std::vector<std::string> order;
  std::unordered_set<long long> visited;
  std::vector<long long> pending;

  long long node(const char* cls, const void* p) {
    auto it = nodeIds.find(p);
    long long id;
    if (it == nodeIds.end()) {
      id = nextNode--;
      nodeIds[p] = id;
      nodesById[id] = NodeRec{cls, const_cast<void*>(p)};
    } else id = it->second;
    // a call that doesn't change its nodes: anything the tests already have is unchanged
    if (!deep && nodesById[id].known) return id;
    if (visited.insert(id).second) pending.push_back(id);
    return id;
  }

  Val flush() {
    while (!pending.empty()) {
      long long id = pending.back();
      pending.pop_back();
      NodeRec& rec = nodesById[id];
      std::vector<Val> row = nodeRow(rec.cls, rec.ptr);
      uint64_t rh = rowHash(row);
      NodeRec& r2 = nodesById[id];  // nodeRow may have added nodes (rehash)
      if (r2.known && r2.snap == rh) continue;
      r2.snap = rh;
      r2.known = true;
      const auto& fields = nodeFields(r2.cls);
      auto g = groups.find(r2.cls);
      if (g == groups.end()) {
        g = groups.emplace(r2.cls, Group{}).first;
        g->second.cols.resize(fields.size());
        order.push_back(r2.cls);
      }
      g->second.ids.emplace_back(id);
      for (size_t k = 0; k < fields.size() && k < row.size(); k++) g->second.cols[k].push_back(std::move(row[k]));
    }
    Val out = Val::array();
    for (auto& c : order) {
      Group& g = groups[c];
      const auto& fields = nodeFields(c);
      Val cols = Val::object();
      for (size_t k = 0; k < fields.size(); k++) cols.o.emplace_back(fields[k], Val(std::move(g.cols[k])));
      out.a.push_back(Val{{"cls", Val(c)}, {"ids", Val(std::move(g.ids))}, {"cols", std::move(cols)}});
    }
    return out;
  }
};
Enc* E = nullptr;
}  // namespace

long long nodeId(const char* cls, const void* p) { return E->node(cls, p); }
void* nodePtr(long long id) {
  auto it = nodesById.find(id);
  if (it == nodesById.end()) throw JsError("Error", "bridge: unknown node " + std::to_string(id));
  return it->second.ptr;
}
Val handleVal(const std::string& cls, void* p) {
  if (!p) return nullptr;
  auto it = handleIds.find(p);
  long long h;
  if (it == handleIds.end()) {
    h = nextHandle++;
    handleIds[p] = h;
    handles[h] = {cls, p};
  } else h = it->second;
  return Val{{"$h", Val(h)}, {"cls", Val(cls)}};
}
void* handlePtr(const Val& v) { return handles.at(v["$h"].get<long long>()).second; }

static void applyNodes(const Val& groups) {
  if (!groups.is_array()) return;
  for (auto& g : groups) {
    const std::string& cls = g["cls"].s;
    for (auto& idj : g["ids"]) {
      long long id = idj.get<long long>();
      if (!nodesById.count(id)) {
        void* p = newNode(cls);
        nodesById[id] = NodeRec{cls, p};
        nodeIds[p] = id;
      }
    }
  }
  for (auto& g : groups) {
    const std::string& cls = g["cls"].s;
    const auto& fields = nodeFields(cls);
    const Val& ids = g["ids"];
    const Val& cols = g["cols"];
    std::vector<const Val*> colp;
    for (auto& f : fields) colp.push_back(cols.contains(f) ? &cols[f] : nullptr);
    for (size_t k = 0; k < ids.size(); k++) {
      long long id = ids[k].get<long long>();
      std::vector<Val> row;
      row.reserve(fields.size());
      for (auto* c : colp) row.push_back(c ? (*c)[k] : Val());
      NodeRec& rec = nodesById[id];
      setNodeRow(cls, rec.ptr, row);
      rec.snap = rowHash(row);
      rec.known = true;
    }
  }
}

// ── value helpers for the generated converters ───────────────────────────────
bool isUndef(const Val& v) { return v.is_object() && v.contains("$undef"); }
bool has(const Val& a, size_t i) { return i < a.size() && !isUndef(a[i]); }
double num(const Val& v) {
  if (v.is_number()) return v.get<double>();
  if (v.is_object() && v.contains("$num")) {
    const std::string& s = v["$num"].s;
    if (s == "NaN") return std::numeric_limits<double>::quiet_NaN();
    return s[0] == '-' ? -std::numeric_limits<double>::infinity() : std::numeric_limits<double>::infinity();
  }
  if (v.is_null()) return 0;
  throw JsError("TypeError", "expected a number, got " + v.dump());
}
static int infSign(const Val& v) {
  if (!v.is_object() || !v.contains("$num")) return 0;
  const std::string& s = v["$num"].s;
  return s == "Infinity" ? 1 : s == "-Infinity" ? -1 : 0;
}
long long toLong(const Val& v) {
  if (v.is_number_integer()) return v.i;
  double d = num(v);
  if (d != std::rint(d) || std::isinf(d)) throw JsError("RangeError", "expected an integer, got " + v.dump());
  return (long long)d;
}
int toInt(const Val& v) {
  long long l = toLong(v);
  if (l < INT_MIN || l > INT_MAX) throw JsError("RangeError", "expected a 32-bit integer, got " + std::to_string(l));
  return (int)l;
}
long long toLongInf(const Val& v) {
  if (int s = infSign(v)) return s > 0 ? LLONG_MAX : LLONG_MIN;
  return toLong(v);
}
int toIntInf(const Val& v) {
  if (int s = infSign(v)) return s > 0 ? INT_MAX : INT_MIN;
  return toInt(v);
}
Val encNum(double d) { return Val(d); }
bool toBool(const Val& v) {
  if (v.is_boolean()) return v.b;
  if (v.is_number()) return v.get<double>() != 0;
  return !v.is_null();
}
const Val& mapEntries(const Val& v, Val& tmp) {
  if (v.is_object() && v.contains("$map")) return v["$map"];
  tmp = Val::array();
  for (auto& kv : v.o) tmp.a.push_back(Val::array({Val(kv.first), kv.second}));
  return tmp;
}
const Val& setItems(const Val& v) { return v.is_object() && v.contains("$set") ? v["$set"] : v; }

// ── timing + watchdog ─────────────────────────────────────────────────────────
static std::atomic<long long> deadline{0};
static long long limitNs = 10'000'000'000LL;
static long long userNs = 0;
static long long t0 = 0;
static long long nowNs() { return std::chrono::duration_cast<std::chrono::nanoseconds>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
void begin() {
  t0 = nowNs();
  deadline = t0 + limitNs;
}
void end() {
  userNs += nowNs() - t0;
  deadline = 0;
}

// ── the request loop ──────────────────────────────────────────────────────────
static FILE* in = nullptr;
static FILE* out = nullptr;

static bool readLine(std::string& line) {
  line.clear();
  static char buf[1 << 16];
  while (fgets(buf, sizeof buf, in)) {
    line += buf;
    if (!line.empty() && line.back() == '\n') {
      line.pop_back();
      return true;
    }
  }
  return !line.empty();
}
static void send(const Val& msg) {
  std::string s = msg.dump();
  s.push_back('\n');
  fwrite(s.data(), 1, s.size(), out);
  fflush(out);
}
static Val err(const std::string& kind, const std::string& msg) { return Val{{"kind", Val(kind)}, {"message", Val(msg)}}; }
static std::string classify(const std::exception& e, const char* fallback) {
  std::string n = typeid(e).name();
  if (n.find("SyntaxError") != std::string::npos) return "SyntaxError";
  if (n.find("TypeError") != std::string::npos) return "TypeError";
  return fallback;
}

static Val handle(const Val& req) {
  const std::string op = req["op"].is_string() ? req["op"].s : "";
  Enc enc;
  E = &enc;
  deep = true;
  userNs = 0;
  Val res;
  try {
    applyNodes(req["nodes"]);
    const Val& args = req.contains("args") ? req["args"] : NULL_VAL;
    static const Val EMPTY = Val::array();
    const Val& a = args.is_array() ? args : EMPTY;
    std::vector<Val> sync(a.size());
    Val value;
    if (op == "call") value = dispatchCall(req["name"].s, a, sync);
    else if (op == "new") value = dispatchNew(req["cls"].s, a, sync);
    else if (op == "method") {
      auto& h = handles.at(req["h"].get<long long>());
      value = dispatchMethod(h.first, h.second, req["name"].s, a, sync);
    } else if (op == "static") value = dispatchStatic(req["cls"].s, req["name"].s, a, sync);
    else if (op == "get") {
      auto& h = handles.at(req["h"].get<long long>());
      value = dispatchGet(h.first, h.second, req["name"].s);
    } else if (op == "noop") value = nullptr;
    else if (op == "free") {
      for (auto& idj : req["ids"]) {
        auto it = nodesById.find(idj.get<long long>());
        if (it != nodesById.end()) {
          nodeIds.erase(it->second.ptr);
          nodesById.erase(it);
        }
      }
    } else throw JsError("Error", "bridge: unsupported operation " + op);
    res = Val{{"ok", Val(true)}, {"value", std::move(value)}};
    bool any = false;
    for (auto& s : sync) any |= !s.is_null();
    if (any) res["sync"] = Val(std::move(sync));
  } catch (const JsError& e) {
    deadline = 0;
    res = Val{{"ok", Val(false)}, {"error", err(e.kind, e.what())}};
  } catch (const std::invalid_argument& e) {
    deadline = 0;
    res = Val{{"ok", Val(false)}, {"error", err(classify(e, "RangeError"), e.what())}};
  } catch (const std::out_of_range& e) {
    deadline = 0;
    res = Val{{"ok", Val(false)}, {"error", err("RangeError", e.what())}};
  } catch (const std::domain_error& e) {
    deadline = 0;
    res = Val{{"ok", Val(false)}, {"error", err("RangeError", e.what())}};
  } catch (const std::length_error& e) {
    deadline = 0;
    res = Val{{"ok", Val(false)}, {"error", err("RangeError", e.what())}};
  } catch (const std::range_error& e) {
    deadline = 0;
    res = Val{{"ok", Val(false)}, {"error", err("RangeError", e.what())}};
  } catch (const std::bad_alloc&) {
    deadline = 0;
    res = Val{{"ok", Val(false)}, {"error", err("Error", "std::bad_alloc: your program used too much memory")}};
  } catch (const std::exception& e) {
    deadline = 0;
    res = Val{{"ok", Val(false)}, {"error", err(classify(e, "Error"), e.what())}};
  } catch (...) {
    deadline = 0;
    res = Val{{"ok", Val(false)}, {"error", err("Error", "your code threw a non-std::exception value")}};
  }
  Val nodes = enc.flush();
  if (!nodes.empty()) res["nodes"] = std::move(nodes);
  res["ms"] = Val(userNs / 1e6);
  E = nullptr;
  return res;
}

static void serve() {
  in = fopen(getenv("QB_REQ"), "r");
  out = fopen(getenv("QB_RES"), "w");
  send(Val{{"ready", Val(1)}});
  std::string line;
  double deferredMs = 0;
  Val deferredErr;
  while (readLine(line)) {
    Val req, res;
    try {
      req = Val::parse(line);
      res = handle(req);
    } catch (const std::exception& e) {
      req = Val::object();
      res = Val{{"ok", Val(false)}, {"error", err("Error", std::string("bridge error: ") + e.what())}, {"ms", Val(0)}};
    }
    fflush(stdout);
    if (req["noreply"].is_boolean() && req["noreply"].b) {
      deferredMs += res["ms"].get<double>();
      if (!res["ok"].b && deferredErr.is_null()) {
        deferredErr = res["error"];
        deferredErr["name"] = req["name"].is_string() ? req["name"] : Val("?");
      }
      continue;
    }
    if (deferredMs > 0) {
      res["ms"] = Val(res["ms"].get<double>() + deferredMs);
      deferredMs = 0;
    }
    if (!deferredErr.is_null()) {
      Val ms = res["ms"];
      res = Val{{"ok", Val(false)}, {"deferredError", std::move(deferredErr)}, {"ms", std::move(ms)}};
      deferredErr = Val();
    }
    send(res);
  }
}

static void* serveThread(void*) {
  serve();
  return nullptr;
}

int run() {
  if (const char* l = getenv("QB_CALL_TIMEOUT_MS")) limitNs = atoll(l) * 1'000'000LL;
  std::thread([] {
    for (;;) {
      std::this_thread::sleep_for(std::chrono::milliseconds(50));
      long long d = deadline.load();
      if (d && nowNs() > d) {
        fflush(stdout);
        _exit(124);
      }
    }
  }).detach();
  pthread_attr_t attr;
  pthread_attr_init(&attr);
  pthread_attr_setstacksize(&attr, (size_t)1 << 30);  // deep recursion
  pthread_t t;
  pthread_create(&t, &attr, serveThread, nullptr);
  pthread_join(t, nullptr);
  fflush(stdout);
  _exit(0);
}

}  // namespace qb

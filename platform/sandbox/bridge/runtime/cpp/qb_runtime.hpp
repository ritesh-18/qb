// C++ half of the language bridge: request loop, node/handle registries, error mapping, watchdog.
// Included once by the generated qb_main.cpp, after the learner's solution.cpp and before the generated glue.
#pragma once
#include <bits/stdc++.h>
#include <nlohmann/json.hpp>
#include <pthread.h>
#include <unistd.h>

namespace qb {
using json = nlohmann::json;

struct JsError : std::runtime_error {
  std::string kind;
  JsError(std::string k, const std::string& m) : std::runtime_error(m), kind(std::move(k)) {}
};

// ── registries ────────────────────────────────────────────────────────────────
struct NodeRec {
  std::string cls;
  void* ptr;
};
inline std::unordered_map<long long, NodeRec> nodesById;
inline std::unordered_map<const void*, long long> nodeIds;
inline long long nextNode = -1;
inline std::unordered_map<long long, std::pair<std::string, void*>> handles;
inline std::unordered_map<const void*, long long> handleIds;
inline long long nextHandle = 1;
/** node id -> hash of its row as both sides last saw it (a hash, not the row: big trees stay small) */
inline std::unordered_map<long long, size_t> snap;
inline size_t rowHash(const std::vector<json>& row) {
  size_t h = 1469598103934665603ULL;
  for (auto& x : row) h = (h ^ std::hash<json>{}(x)) * 1099511628211ULL;
  return h;
}
inline std::unordered_set<long long> jsKnows;
/** true while handling a call that may change the nodes it was given */
inline bool deep = true;

// Implemented by the generated glue.
std::vector<json> nodeRow(const std::string& cls, void* p);
void setNodeRow(const std::string& cls, void* p, const std::vector<json>& row);
void* newNode(const std::string& cls);
const std::vector<std::string>& nodeFields(const std::string& cls);
json dispatchCall(const std::string& name, const json& a, std::vector<json>& sync);
json dispatchNew(const std::string& cls, const json& a, std::vector<json>& sync);
json dispatchMethod(const std::string& cls, void* self, const std::string& name, const json& a, std::vector<json>& sync);
json dispatchStatic(const std::string& cls, const std::string& name, const json& a, std::vector<json>& sync);
json dispatchGet(const std::string& cls, void* self, const std::string& name);

struct Enc {
  std::map<std::string, json> groups;
  std::vector<std::string> order;
  std::unordered_set<long long> visited;
  std::vector<std::pair<long long, NodeRec>> pending;

  long long node(const std::string& cls, const void* p) {
    auto it = nodeIds.find(p);
    long long id;
    if (it == nodeIds.end()) {
      id = nextNode--;
      nodeIds[p] = id;
      nodesById[id] = NodeRec{cls, const_cast<void*>(p)};
    } else id = it->second;
    // a call that doesn't change its nodes: anything the tests already have is unchanged
    if (!deep && jsKnows.count(id)) return id;
    if (visited.insert(id).second) pending.push_back({id, NodeRec{cls, const_cast<void*>(p)}});
    return id;
  }

  json flush() {
    while (!pending.empty()) {
      auto [id, rec] = pending.back();
      pending.pop_back();
      std::vector<json> row = nodeRow(rec.cls, rec.ptr);
      size_t rh = rowHash(row);
      auto s = snap.find(id);
      if (jsKnows.count(id) && s != snap.end() && s->second == rh) continue;
      snap[id] = rh;
      jsKnows.insert(id);
      auto g = groups.find(rec.cls);
      const auto& fields = nodeFields(rec.cls);
      if (g == groups.end()) {
        json ng = {{"cls", rec.cls}, {"ids", json::array()}, {"cols", json::object()}};
        for (auto& f : fields) ng["cols"][f] = json::array();
        g = groups.emplace(rec.cls, std::move(ng)).first;
        order.push_back(rec.cls);
      }
      g->second["ids"].push_back(id);
      for (size_t k = 0; k < fields.size(); k++) g->second["cols"][fields[k]].push_back(row[k]);
    }
    json out = json::array();
    for (auto& c : order) out.push_back(groups[c]);
    return out;
  }
};
inline Enc* E = nullptr;

template <class T>
json nodeVal(const char* cls, const T* p) {
  if (!p) return nullptr;
  return json{{"$n", E->node(cls, p)}};
}
template <class T>
json nodeRef(const char* cls, const T* p) {
  if (!p) return nullptr;
  return E->node(cls, p);
}
template <class T>
T* nodeOf(const json& v) {
  if (v.is_null()) return nullptr;
  long long id = v.is_object() ? v.at("$n").get<long long>() : v.get<long long>();
  auto it = nodesById.find(id);
  if (it == nodesById.end()) throw JsError("Error", "bridge: unknown node " + std::to_string(id));
  return static_cast<T*>(it->second.ptr);
}
inline json handleVal(const std::string& cls, void* p) {
  if (!p) return nullptr;
  auto it = handleIds.find(p);
  long long h;
  if (it == handleIds.end()) {
    h = nextHandle++;
    handleIds[p] = h;
    handles[h] = {cls, p};
  } else h = it->second;
  return json{{"$h", h}, {"cls", cls}};
}
template <class T>
T* handleOf(const json& v) {
  if (v.is_null()) return nullptr;
  return static_cast<T*>(handles.at(v.at("$h").get<long long>()).second);
}

inline void applyNodes(const json& groups) {
  if (!groups.is_array()) return;
  for (auto& g : groups) {
    std::string cls = g.at("cls");
    for (auto& idj : g.at("ids")) {
      long long id = idj.get<long long>();
      if (!nodesById.count(id)) {
        void* p = newNode(cls);
        nodesById[id] = NodeRec{cls, p};
        nodeIds[p] = id;
      }
    }
  }
  for (auto& g : groups) {
    std::string cls = g.at("cls");
    const auto& fields = nodeFields(cls);
    const json& ids = g.at("ids");
    const json& cols = g.at("cols");
    for (size_t k = 0; k < ids.size(); k++) {
      long long id = ids[k].get<long long>();
      std::vector<json> row;
      row.reserve(fields.size());
      for (auto& f : fields) row.push_back(cols.contains(f) ? cols[f][k] : json(nullptr));
      setNodeRow(cls, nodesById[id].ptr, row);
      snap[id] = rowHash(row);
      jsKnows.insert(id);
    }
  }
}

// ── large arrays sent once, then by id ─────────────────────────────────────────
inline std::unordered_map<long long, std::shared_ptr<void>> arrays;
/** Argument i as a reference: cached arrays are reused in place (no copy per call). */
template <class T, class F>
T& argRef(const json& a, size_t i, std::unique_ptr<T>& hold, F&& dec, T dflt) {
  if (i >= a.size() || (a[i].is_object() && a[i].contains("$undef"))) {
    hold = std::make_unique<T>(std::move(dflt));
    return *hold;
  }
  const json& v = a[i];
  if (v.is_object() && v.contains("$a")) return *static_cast<T*>(arrays.at(v["$a"].get<long long>()).get());
  if (v.is_object() && v.contains("$aset")) {
    auto p = std::make_shared<T>(dec(v["v"]));
    arrays[v["$aset"].get<long long>()] = p;
    return *p;
  }
  hold = std::make_unique<T>(dec(v));
  return *hold;
}

// ── value helpers for the generated converters ───────────────────────────────
inline bool isUndef(const json& v) { return v.is_object() && v.contains("$undef"); }
inline bool has(const json& a, size_t i) { return i < a.size() && !isUndef(a[i]); }
inline double num(const json& v) {
  if (v.is_number()) return v.get<double>();
  if (v.is_object() && v.contains("$num")) {
    std::string s = v["$num"];
    if (s == "NaN") return std::numeric_limits<double>::quiet_NaN();
    return s[0] == '-' ? -std::numeric_limits<double>::infinity() : std::numeric_limits<double>::infinity();
  }
  if (v.is_null()) return 0;
  throw JsError("TypeError", "expected a number, got " + v.dump());
}
inline int infSign(const json& v) {
  if (!v.is_object() || !v.contains("$num")) return 0;
  std::string s = v["$num"];
  return s == "Infinity" ? 1 : s == "-Infinity" ? -1 : 0;
}
inline long long toLong(const json& v) {
  if (v.is_number_integer()) return v.get<long long>();
  double d = num(v);
  if (d != std::rint(d) || std::isinf(d)) throw JsError("RangeError", "expected an integer, got " + v.dump());
  return (long long)d;
}
inline int toInt(const json& v) {
  long long l = toLong(v);
  if (l < INT_MIN || l > INT_MAX) throw JsError("RangeError", "expected a 32-bit integer, got " + std::to_string(l));
  return (int)l;
}
/** For a parameter whose TypeScript default is Infinity: Infinity means "no limit". */
inline int toIntInf(const json& v) {
  if (int s = infSign(v)) return s > 0 ? INT_MAX : INT_MIN;
  return toInt(v);
}
inline long long toLongInf(const json& v) {
  if (int s = infSign(v)) return s > 0 ? LLONG_MAX : LLONG_MIN;
  return toLong(v);
}
inline json encNum(double d) {
  if (std::isnan(d)) return json{{"$num", "NaN"}};
  if (std::isinf(d)) return json{{"$num", d > 0 ? "Infinity" : "-Infinity"}};
  return d;
}
inline bool toBool(const json& v) {
  if (v.is_boolean()) return v.get<bool>();
  if (v.is_number()) return v.get<double>() != 0;
  return !v.is_null();
}
inline const json& mapEntries(const json& v, json& tmp) {
  if (v.is_object() && v.contains("$map")) return v["$map"];
  tmp = json::array();
  for (auto it = v.begin(); it != v.end(); ++it) tmp.push_back(json::array({it.key(), it.value()}));
  return tmp;
}
inline const json& setItems(const json& v) { return v.is_object() && v.contains("$set") ? v["$set"] : v; }

// ── timing + watchdog ─────────────────────────────────────────────────────────
inline std::atomic<long long> deadline{0};
inline long long limitNs = 10'000'000'000LL;
inline long long userNs = 0;
inline long long t0 = 0;
inline long long nowNs() { return std::chrono::duration_cast<std::chrono::nanoseconds>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
inline void begin() {
  t0 = nowNs();
  deadline = t0 + limitNs;
}
inline void end() {
  userNs += nowNs() - t0;
  deadline = 0;
}
struct Timer {
  Timer() { begin(); }
  ~Timer() { end(); }
};

// ── errors ────────────────────────────────────────────────────────────────────
inline json errorOf(const std::string& kind, const std::string& msg) { return json{{"kind", kind}, {"message", msg}}; }

// ── main loop ─────────────────────────────────────────────────────────────────
inline FILE* in = nullptr;
inline FILE* out = nullptr;

inline bool readLine(std::string& line) {
  line.clear();
  char buf[1 << 16];
  while (fgets(buf, sizeof buf, in)) {
    line += buf;
    if (!line.empty() && line.back() == '\n') {
      line.pop_back();
      return true;
    }
  }
  return !line.empty();
}

inline void send(const json& msg) {
  std::string s = msg.dump(-1, ' ', false, json::error_handler_t::replace);
  s.push_back('\n');
  fwrite(s.data(), 1, s.size(), out);
  fflush(out);
}

inline json handle(const json& req) {
  std::string op = req.value("op", "");
  Enc enc;
  E = &enc;
  deep = true;
  userNs = 0;
  json res;
  try {
    applyNodes(req.contains("nodes") ? req["nodes"] : json());
    json args = req.contains("args") ? req["args"] : json::array();
    std::vector<json> sync(args.size(), nullptr);
    json value;
    if (op == "call") value = dispatchCall(req.at("name"), args, sync);
    else if (op == "new") value = dispatchNew(req.at("cls"), args, sync);
    else if (op == "method") {
      auto& h = handles.at(req.at("h").get<long long>());
      value = dispatchMethod(h.first, h.second, req.at("name"), args, sync);
    } else if (op == "static") value = dispatchStatic(req.at("cls"), req.at("name"), args, sync);
    else if (op == "get") {
      auto& h = handles.at(req.at("h").get<long long>());
      value = dispatchGet(h.first, h.second, req.at("name"));
    } else if (op == "noop") value = nullptr;
    else if (op == "free") {
      for (auto& idj : req.at("ids")) {
        long long id = idj.get<long long>();
        auto it = nodesById.find(id);
        if (it != nodesById.end()) {
          nodeIds.erase(it->second.ptr);
          nodesById.erase(it);
        }
        snap.erase(id);
        jsKnows.erase(id);
      }
      value = nullptr;
    }
    else throw JsError("Error", "bridge: unsupported operation " + op);
    res = {{"ok", true}, {"value", value}};
    bool any = false;
    for (auto& s : sync) any |= !s.is_null();
    if (any) res["sync"] = sync;
  } catch (const JsError& e) {
    deadline = 0;
    res = {{"ok", false}, {"error", errorOf(e.kind, e.what())}};
  } catch (const std::invalid_argument& e) {
    deadline = 0;
    res = {{"ok", false}, {"error", errorOf(std::string(typeid(e).name()).find("SyntaxError") != std::string::npos ? "SyntaxError" : "RangeError", e.what())}};
  } catch (const std::out_of_range& e) {
    deadline = 0;
    res = {{"ok", false}, {"error", errorOf("RangeError", e.what())}};
  } catch (const std::domain_error& e) {
    deadline = 0;
    res = {{"ok", false}, {"error", errorOf("RangeError", e.what())}};
  } catch (const std::length_error& e) {
    deadline = 0;
    res = {{"ok", false}, {"error", errorOf("RangeError", e.what())}};
  } catch (const std::range_error& e) {
    deadline = 0;
    res = {{"ok", false}, {"error", errorOf("RangeError", e.what())}};
  } catch (const json::exception& e) {
    deadline = 0;
    res = {{"ok", false}, {"error", errorOf("Error", std::string("bridge: ") + e.what())}};
  } catch (const std::bad_alloc&) {
    deadline = 0;
    res = {{"ok", false}, {"error", errorOf("Error", "std::bad_alloc: your program used too much memory")}};
  } catch (const std::exception& e) {
    deadline = 0;
    std::string n = typeid(e).name();
    res = {{"ok", false}, {"error", errorOf(n.find("SyntaxError") != std::string::npos ? "SyntaxError" : n.find("TypeError") != std::string::npos ? "TypeError" : "Error", e.what())}};
  } catch (...) {
    deadline = 0;
    res = {{"ok", false}, {"error", errorOf("Error", "your code threw a non-std::exception value")}};
  }
  json nodes = enc.flush();
  if (!nodes.empty()) res["nodes"] = nodes;
  res["ms"] = userNs / 1e6;
  E = nullptr;
  return res;
}

inline void serve() {
  in = fopen(getenv("QB_REQ"), "r");
  out = fopen(getenv("QB_RES"), "w");
  send(json{{"ready", 1}});
  std::string line;
  double deferredMs = 0;
  json deferredErr = nullptr;
  while (readLine(line)) {
    json req, res;
    try {
      req = json::parse(line);
      res = handle(req);
    } catch (const std::exception& e) {
      req = json::object();
      res = {{"ok", false}, {"error", errorOf("Error", std::string("bridge error: ") + e.what())}, {"ms", 0}};
    }
    fflush(stdout);
    if (req.value("noreply", false)) {
      deferredMs += res.value("ms", 0.0);
      if (!res.value("ok", false) && deferredErr.is_null()) {
        deferredErr = res["error"];
        deferredErr["name"] = req.value("name", "?");
      }
      continue;
    }
    if (deferredMs > 0) {
      res["ms"] = res.value("ms", 0.0) + deferredMs;
      deferredMs = 0;
    }
    if (!deferredErr.is_null()) {
      res = {{"ok", false}, {"deferredError", deferredErr}, {"ms", res["ms"]}};
      deferredErr = nullptr;
    }
    send(res);
  }
}

inline void* serveThread(void*) {
  serve();
  return nullptr;
}

inline int run() {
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

/** Throw for invalid input: the tests see a JavaScript RangeError. std::invalid_argument works too. */
struct RangeError : std::invalid_argument {
  using std::invalid_argument::invalid_argument;
};
/** Throw where the TypeScript version throws TypeError. */
struct TypeError : std::runtime_error {
  using std::runtime_error::runtime_error;
};
/** Throw where the TypeScript version throws SyntaxError (parsers). */
struct SyntaxError : std::runtime_error {
  using std::runtime_error::runtime_error;
};

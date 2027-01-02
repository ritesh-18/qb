// C++ half of the language bridge: declarations shared by the generated qb_main.cpp and libqb (qb_runtime.cpp).
// Kept light on purpose: everything heavy (JSON parsing/printing, registries, the request loop) is compiled once
// into libqb.a in the sandbox image, so a submission compiles only the learner's code plus thin typed glue.
#pragma once
#include <bits/stdc++.h>

namespace qb {

/** A JSON value (the wire format). */
struct Val {
  enum Type : unsigned char { Null, Bool, Int, Dbl, Str, Arr, Obj };
  Type t = Null;
  bool b = false;
  long long i = 0;
  double d = 0;
  std::string s;
  std::vector<Val> a;
  std::vector<std::pair<std::string, Val>> o;

  Val() = default;
  Val(std::nullptr_t) {}
  Val(bool v) : t(Bool), b(v) {}
  Val(int v) : t(Int), i(v) {}
  Val(long v) : t(Int), i(v) {}
  Val(long long v) : t(Int), i(v) {}
  Val(unsigned v) : t(Int), i(v) {}
  Val(unsigned long v) : t(Int), i((long long)v) {}
  Val(unsigned long long v) : t(Int), i((long long)v) {}
  Val(double v) : t(Dbl), d(v) {}
  Val(float v) : t(Dbl), d(v) {}
  Val(const char* v) : t(Str), s(v) {}
  Val(const std::string& v) : t(Str), s(v) {}
  Val(std::string&& v) : t(Str), s(std::move(v)) {}
  Val(std::vector<Val> v) : t(Arr), a(std::move(v)) {}
  /** object literal: Val{{"key", value}, ...} */
  Val(std::initializer_list<std::pair<std::string, Val>> kv) : t(Obj), o(kv) {}

  static Val array() { Val v; v.t = Arr; return v; }
  static Val array(std::initializer_list<Val> xs) { Val v; v.t = Arr; v.a = xs; return v; }
  static Val object() { Val v; v.t = Obj; return v; }

  bool is_null() const { return t == Null; }
  bool is_boolean() const { return t == Bool; }
  bool is_number() const { return t == Int || t == Dbl; }
  bool is_number_integer() const { return t == Int; }
  bool is_string() const { return t == Str; }
  bool is_array() const { return t == Arr; }
  bool is_object() const { return t == Obj; }
  size_t size() const { return t == Arr ? a.size() : t == Obj ? o.size() : 0; }
  bool empty() const { return size() == 0; }
  bool contains(const std::string& k) const;
  const Val& operator[](const std::string& k) const;
  Val& operator[](const std::string& k);
  const Val& operator[](const char* k) const { return (*this)[std::string(k)]; }
  Val& operator[](const char* k) { return (*this)[std::string(k)]; }
  const Val& operator[](size_t n) const { return a[n]; }
  Val& operator[](size_t n) { return a[n]; }
  const Val& operator[](int n) const { return a[(size_t)n]; }
  const Val& at(const std::string& k) const;
  void push_back(Val v) {
    if (t != Arr) {
      t = Arr;
      a.clear();
    }
    a.push_back(std::move(v));
  }
  std::vector<Val>::const_iterator begin() const { return a.begin(); }
  std::vector<Val>::const_iterator end() const { return a.end(); }
  template <class T>
  T get() const;
  std::string dump() const;
  bool operator==(const Val& x) const;
  bool operator!=(const Val& x) const { return !(*this == x); }
  static Val parse(const std::string& text);
};
template <>
inline long long Val::get<long long>() const { return t == Dbl ? (long long)d : i; }
template <>
inline int Val::get<int>() const { return (int)(t == Dbl ? (long long)d : i); }
template <>
inline double Val::get<double>() const { return t == Int ? (double)i : d; }
template <>
inline bool Val::get<bool>() const { return b; }
template <>
inline std::string Val::get<std::string>() const {
  if (t != Str) throw std::runtime_error("bridge: expected a string");
  return s;
}
using json = Val;

struct JsError : std::runtime_error {
  std::string kind;
  JsError(std::string k, const std::string& m) : std::runtime_error(m), kind(std::move(k)) {}
};

// ── implemented by the generated glue ───────────────────────────────────────
std::vector<Val> nodeRow(const std::string& cls, void* p);
void setNodeRow(const std::string& cls, void* p, const std::vector<Val>& row);
void* newNode(const std::string& cls);
const std::vector<std::string>& nodeFields(const std::string& cls);
Val dispatchCall(const std::string& name, const Val& a, std::vector<Val>& sync);
Val dispatchNew(const std::string& cls, const Val& a, std::vector<Val>& sync);
Val dispatchMethod(const std::string& cls, void* self, const std::string& name, const Val& a, std::vector<Val>& sync);
Val dispatchStatic(const std::string& cls, const std::string& name, const Val& a, std::vector<Val>& sync);
Val dispatchGet(const std::string& cls, void* self, const std::string& name);

// ── libqb ──────────────────────────────────────────────────────────────────
extern bool deep;  // true while handling a call that may change the nodes it was given
long long nodeId(const char* cls, const void* p);  // registers p and queues it for sending when needed
void* nodePtr(long long id);
Val handleVal(const std::string& cls, void* p);
void* handlePtr(const Val& v);
extern std::unordered_map<long long, std::shared_ptr<void>> arrays;  // large arrays sent once, then by id

bool isUndef(const Val& v);
bool has(const Val& a, size_t i);
double num(const Val& v);
long long toLong(const Val& v);
int toInt(const Val& v);
long long toLongInf(const Val& v);  // for a parameter whose TypeScript default is Infinity
int toIntInf(const Val& v);
Val encNum(double d);
bool toBool(const Val& v);
const Val& mapEntries(const Val& v, Val& tmp);
const Val& setItems(const Val& v);
void begin();
void end();
struct Timer {
  Timer() { begin(); }
  ~Timer() { end(); }
};
int run();

template <class T>
Val nodeVal(const char* cls, const T* p) {
  if (!p) return nullptr;
  return Val{{"$n", Val(nodeId(cls, p))}};
}
template <class T>
Val nodeRef(const char* cls, const T* p) {
  if (!p) return nullptr;
  return Val(nodeId(cls, p));
}
template <class T>
T* nodeOf(const Val& v) {
  if (v.is_null()) return nullptr;
  long long id = v.is_object() ? v["$n"].get<long long>() : v.get<long long>();
  return static_cast<T*>(nodePtr(id));
}
template <class T>
T* handleOf(const Val& v) {
  if (v.is_null()) return nullptr;
  return static_cast<T*>(handlePtr(v));
}
/** Argument i as a reference: cached arrays are reused in place (no copy per call). */
template <class T, class F>
T& argRef(const Val& a, size_t i, std::unique_ptr<T>& hold, F&& dec, T dflt) {
  if (!has(a, i)) {
    hold = std::make_unique<T>(std::move(dflt));
    return *hold;
  }
  const Val& v = a[i];
  if (v.is_object() && v.contains("$a")) return *static_cast<T*>(arrays.at(v["$a"].get<long long>()).get());
  if (v.is_object() && v.contains("$aset")) {
    auto p = std::make_shared<T>(dec(v["v"]));
    arrays[v["$aset"].get<long long>()] = p;
    return *p;
  }
  hold = std::make_unique<T>(dec(v));
  return *hold;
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

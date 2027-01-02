// Decode String.
// L1 decodeString: a stack of (text before '[', repeat count) frames. O(output length).
// L2 decodedLength: the same stack over lengths only, never building the string. O(n).
// L3 charAtDecoded: parse into a tree of groups with cached lengths, then descend: skip whole parts,
//    and inside a repeated group reduce k modulo one copy's length. O(n) parse, O(n) query.

namespace {

struct Group {
    // Each part is either literal text or a repeated subgroup.
    struct Part {
        string text;
        long long times = 0;
        unique_ptr<Group> group;
        long long length = 0;
    };
    vector<Part> parts;
    long long length = 0;
};

unique_ptr<Group> parse(const string& s) {
    auto root = make_unique<Group>();
    vector<pair<Group*, long long>> stack;  // (parent, repeat count)
    Group* group = root.get();
    long long num = 0;
    for (char ch : s) {
        if (isdigit((unsigned char)ch)) num = num * 10 + (ch - '0');
        else if (ch == '[') {
            stack.push_back({group, num});
            group->parts.push_back({});  // placeholder for the subgroup
            group->parts.back().group = make_unique<Group>();
            group = group->parts.back().group.get();
            num = 0;
        } else if (ch == ']') {
            auto [parent, times] = stack.back();
            stack.pop_back();
            auto& part = parent->parts.back();
            part.times = times;
            part.length = times * group->length;
            parent->length += part.length;
            group = parent;
        } else {
            if (group->parts.empty() || group->parts.back().group) group->parts.push_back({});
            group->parts.back().text += ch;
            group->parts.back().length++;
            group->length++;
        }
    }
    return root;
}

}  // namespace

class Solution {
public:
    string decodeString(string& s) {
        vector<pair<string, int>> stack;  // (text before '[', repeat count)
        string current;
        int num = 0;
        for (char ch : s) {
            if (isdigit((unsigned char)ch)) num = num * 10 + (ch - '0');
            else if (ch == '[') {
                stack.push_back({move(current), num});
                current.clear();
                num = 0;
            } else if (ch == ']') {
                auto [before, times] = move(stack.back());
                stack.pop_back();
                before.reserve(before.size() + current.size() * times);
                for (int t = 0; t < times; t++) before += current;
                current = move(before);
            } else {
                current += ch;
            }
        }
        return current;
    }

    long long decodedLength(string& s) {
        vector<pair<long long, long long>> stack;  // (length before '[', repeat count)
        long long len = 0, num = 0;
        for (char ch : s) {
            if (isdigit((unsigned char)ch)) num = num * 10 + (ch - '0');
            else if (ch == '[') {
                stack.push_back({len, num});
                len = num = 0;
            } else if (ch == ']') {
                auto [before, times] = stack.back();
                stack.pop_back();
                len = before + times * len;
            } else {
                len++;
            }
        }
        return len;
    }

    string charAtDecoded(string& s, long long k) {
        auto root = parse(s);
        const Group* group = root.get();
        if (k < 0 || k >= group->length)
            throw RangeError("index " + to_string(k) + " out of range for decoded length " +
                             to_string(group->length));
        for (;;) {
            size_t i = 0;
            while (k >= group->parts[i].length) k -= group->parts[i++].length;
            const auto& part = group->parts[i];
            if (!part.group) return string(1, part.text[k]);
            // Every copy of a repeated group is identical: only the offset within one copy matters.
            group = part.group.get();
            k %= group->length;
        }
    }
};

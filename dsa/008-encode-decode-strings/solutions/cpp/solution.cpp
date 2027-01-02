// Encode and Decode Strings: '<length>#<string>' per item.
// Lengths count UTF-16 code units (as in JavaScript), so a 4-byte UTF-8 character counts 2.
// L1 encode: O(total length).
// L1/L2 decode: read the length, expect '#', take exactly that many units. O(n); SyntaxError when malformed.
// L3 StreamDecoder: a two-state machine (reading a length / reading a body); each byte is handled once.

namespace {

// Byte length of the UTF-8 sequence that starts with c, and how many UTF-16 units it encodes.
int utf8Len(unsigned char c) { return c < 0x80 ? 1 : c < 0xE0 ? 2 : c < 0xF0 ? 3 : 4; }
int utf16Units(unsigned char lead) { return utf8Len(lead) == 4 ? 2 : 1; }

long long utf16Length(const string& s) {
    long long units = 0;
    for (size_t i = 0; i < s.size(); i += utf8Len(s[i])) units += utf16Units(s[i]);
    return units;
}

}  // namespace

class Solution {
public:
    string encode(vector<string>& strs) {
        string out;
        for (const string& s : strs) {
            out += to_string(utf16Length(s));
            out += '#';
            out += s;
        }
        return out;
    }

    vector<string> decode(string& encoded) {
        vector<string> out;
        size_t i = 0, n = encoded.size();
        while (i < n) {
            long long len = 0;
            size_t lenStart = i;
            while (i < n && isdigit((unsigned char)encoded[i])) len = len * 10 + (encoded[i++] - '0');
            if (i == lenStart) throw SyntaxError("expected a length at position " + to_string(i));
            if (i >= n || encoded[i] != '#') throw SyntaxError("expected '#' at position " + to_string(i));
            i++;  // skip '#'
            size_t start = i;
            // The body is read by length, never scanned for '#'.
            while (len > 0 && i < n) {
                len -= utf16Units(encoded[i]);
                i += utf8Len(encoded[i]);
            }
            if (len > 0 || i > n) throw SyntaxError("length runs past the end of the input");
            out.push_back(encoded.substr(start, i - start));
        }
        return out;
    }
};

class StreamDecoder {
    bool inBody = false;
    int lenDigits = 0;   // digits read for the current length
    long long len = 0;
    long long remaining = 0;  // UTF-16 units still to read for the current body
    string body;

    void finish(vector<string>& out) {
        out.push_back(move(body));
        body.clear();
        inBody = false;
        len = 0;
        lenDigits = 0;
    }

public:
    StreamDecoder() {}

    vector<string> push(string& chunk) {
        vector<string> out;
        size_t i = 0;
        while (i < chunk.size()) {
            if (!inBody) {
                char c = chunk[i];
                if (isdigit((unsigned char)c)) {
                    len = len * 10 + (c - '0');
                    lenDigits++;
                } else if (c == '#' && lenDigits > 0) {
                    inBody = true;
                    remaining = len;
                    if (remaining == 0) finish(out);
                } else {
                    throw SyntaxError(string("unexpected '") + c + "' while reading a length");
                }
                i++;
            } else {
                size_t start = i;
                while (remaining > 0 && i < chunk.size()) {
                    remaining -= utf16Units(chunk[i]);
                    i += utf8Len(chunk[i]);
                }
                body.append(chunk, start, i - start);
                if (remaining <= 0) finish(out);
            }
        }
        return out;
    }

    void end() {
        if (inBody || lenDigits > 0) throw SyntaxError("stream ended in the middle of an item");
    }
};

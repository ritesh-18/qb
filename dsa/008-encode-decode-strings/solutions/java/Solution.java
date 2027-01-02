// L1/L2 encode/decode: length-prefixed framing "<len>#<body>"; bodies are read by length, never
//   scanned, so any character is allowed. O(total length).
// L3 StreamDecoder: a two-state machine (reading a length / reading a body); each char handled once.
import java.util.*;

class Solution {
    public String encode(String[] strs) {
        StringBuilder sb = new StringBuilder();
        for (String s : strs) sb.append(s.length()).append('#').append(s);
        return sb.toString();
    }

    public String[] decode(String encoded) {
        List<String> out = new ArrayList<>();
        int n = encoded.length();
        int i = 0;
        while (i < n) {
            long len = 0;
            int lenStart = i;
            while (i < n && encoded.charAt(i) >= '0' && encoded.charAt(i) <= '9') {
                len = len * 10 + (encoded.charAt(i) - '0');
                i++;
            }
            if (i == lenStart) throw new SyntaxError("expected a length at position " + i);
            if (i >= n || encoded.charAt(i) != '#') throw new SyntaxError("expected '#' at position " + i);
            i++; // skip '#'
            if (i + len > n) throw new SyntaxError("length " + len + " runs past the end of the input");
            out.add(encoded.substring(i, i + (int) len));
            i += (int) len;
        }
        return out.toArray(new String[0]);
    }
}

class StreamDecoder {
    private boolean inBody = false;
    private int lenDigits = 0;
    private long len = 0;
    private long remaining = 0;
    private final StringBuilder part = new StringBuilder();

    public StreamDecoder() {
    }

    public String[] push(String chunk) {
        List<String> out = new ArrayList<>();
        int i = 0;
        while (i < chunk.length()) {
            if (!inBody) {
                char c = chunk.charAt(i);
                if (c >= '0' && c <= '9') {
                    len = len * 10 + (c - '0');
                    lenDigits++;
                } else if (c == '#' && lenDigits > 0) {
                    inBody = true;
                    remaining = len;
                    if (remaining == 0) finish(out);
                } else {
                    throw new SyntaxError("unexpected '" + c + "' while reading a length");
                }
                i++;
            } else {
                int take = (int) Math.min(remaining, chunk.length() - i);
                part.append(chunk, i, i + take);
                remaining -= take;
                i += take;
                if (remaining == 0) finish(out);
            }
        }
        return out.toArray(new String[0]);
    }

    public void end() {
        if (inBody || lenDigits > 0) throw new SyntaxError("stream ended in the middle of an item");
    }

    private void finish(List<String> out) {
        out.add(part.toString());
        part.setLength(0);
        inBody = false;
        len = 0;
        lenDigits = 0;
    }
}

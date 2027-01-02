// L1, L2: union-find over emails (each new email gets an id); groups keep their member lists,
//         merged small-into-large, and the name of their earliest account. O(E log E) overall.
// L3: the same structure, kept online: add, accountOf, count and snapshot at any time.
import java.util.*;

class Solution {
    public String[][] accountsMerge(String[][] accounts) {
        AccountIndex index = new AccountIndex();
        for (String[] acc : accounts) {
            if (acc.length < 2) throw new IllegalArgumentException("each account must be [name, email, ...]");
            index.add(acc[0], Arrays.copyOfRange(acc, 1, acc.length));
        }
        return index.snapshot();
    }
}

class AccountIndex {
    private final Map<String, Integer> id = new HashMap<>();
    private final List<Integer> parent = new ArrayList<>();
    private final List<List<String>> members = new ArrayList<>(); // valid at roots only
    private final List<String> name = new ArrayList<>();          // valid at roots only
    private final List<Integer> order = new ArrayList<>();        // valid at roots only: first account's arrival
    private int groups = 0;
    private int added = 0;

    public AccountIndex() {
    }

    private int find(int x) {
        int r = x;
        while (parent.get(r) != r) r = parent.get(r);
        while (parent.get(x) != r) {
            int next = parent.get(x);
            parent.set(x, r);
            x = next;
        }
        return r;
    }

    private void union(int a, int b) {
        int ra = find(a), rb = find(b);
        if (ra == rb) return;
        if (members.get(ra).size() < members.get(rb).size()) { int t = ra; ra = rb; rb = t; }
        parent.set(rb, ra);
        members.get(ra).addAll(members.get(rb)); // small into large
        members.set(rb, new ArrayList<>());
        if (order.get(rb) < order.get(ra)) { // keep the earliest account's name
            order.set(ra, order.get(rb));
            name.set(ra, name.get(rb));
        }
        groups--;
    }

    public void add(String name, String[] emails) {
        if (emails.length == 0) throw new IllegalArgumentException("an account needs at least one email");
        int arrival = added++;
        int first = -1;
        for (String e : emails) {
            Integer x = id.get(e);
            if (x == null) {
                x = parent.size();
                id.put(e, x);
                parent.add(x);
                members.add(new ArrayList<>(List.of(e)));
                this.name.add(name);
                order.add(arrival);
                groups++;
            }
            if (first == -1) first = x;
            else union(first, x);
        }
    }

    private String[] accountAt(int root) {
        List<String> emails = new ArrayList<>(members.get(root));
        Collections.sort(emails);
        String[] out = new String[emails.size() + 1];
        out[0] = name.get(root);
        for (int i = 0; i < emails.size(); i++) out[i + 1] = emails.get(i);
        return out;
    }

    public String[] accountOf(String email) {
        Integer x = id.get(email);
        return x == null ? null : accountAt(find(x));
    }

    public int count() {
        return groups;
    }

    public String[][] snapshot() {
        List<String[]> out = new ArrayList<>();
        for (int x = 0; x < parent.size(); x++) {
            if (parent.get(x) == x) out.add(accountAt(x));
        }
        out.sort((a, b) -> a[1].compareTo(b[1])); // emails are unique, so this order is total
        return out.toArray(new String[0][]);
    }
}

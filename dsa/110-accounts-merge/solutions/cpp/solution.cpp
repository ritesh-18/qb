// 110 · Accounts Merge
// Union-find over emails. Each root keeps its email list (merged small-into-large, so each
// email moves O(log n) times) plus the name and arrival order of the group's earliest account.
// accountsMerge / add: O(E log E) overall; accountOf: O(k log k) for a group of k emails.

class AccountIndex {
    unordered_map<string, int> id;
    vector<int> parent;
    vector<vector<string>> members;  // valid at roots only
    vector<string> name;             // valid at roots only
    vector<int> order;               // valid at roots only: when the group's first account arrived
    int groups = 0, added = 0;

    int find(int x) {
        int r = x;
        while (parent[r] != r) r = parent[r];
        while (parent[x] != r) {
            int next = parent[x];
            parent[x] = r;
            x = next;
        }
        return r;
    }

    void unite(int a, int b) {
        int ra = find(a), rb = find(b);
        if (ra == rb) return;
        if (members[ra].size() < members[rb].size()) swap(ra, rb);
        parent[rb] = ra;
        for (auto& e : members[rb]) members[ra].push_back(move(e));
        members[rb].clear();
        members[rb].shrink_to_fit();
        if (order[rb] < order[ra]) {  // keep the earliest account's name
            order[ra] = order[rb];
            name[ra] = name[rb];
        }
        groups--;
    }

    vector<string> describe(int root) const {
        vector<string> emails = members[root];
        sort(emails.begin(), emails.end());
        emails.insert(emails.begin(), name[root]);
        return emails;
    }

public:
    AccountIndex() {}

    void add(string& name_, vector<string>& emails) {
        if (emails.empty()) throw invalid_argument("an account needs at least one email");
        int ord = added++, first = -1;
        for (auto& e : emails) {
            auto it = id.find(e);
            int x;
            if (it == id.end()) {
                x = parent.size();
                id.emplace(e, x);
                parent.push_back(x);
                members.push_back({e});
                name.push_back(name_);
                order.push_back(ord);
                groups++;
            } else {
                x = it->second;
            }
            if (first == -1) first = x;
            else unite(first, x);
        }
    }

    optional<vector<string>> accountOf(string& email) {
        auto it = id.find(email);
        if (it == id.end()) return nullopt;
        return describe(find(it->second));
    }

    int count() { return groups; }

    vector<vector<string>> snapshot() {
        vector<vector<string>> out;
        for (int x = 0; x < (int)parent.size(); x++)
            if (parent[x] == x) out.push_back(describe(x));
        // Emails are unique, so ordering by the first email is total.
        sort(out.begin(), out.end(), [](const vector<string>& a, const vector<string>& b) { return a[1] < b[1]; });
        return out;
    }
};

class Solution {
public:
    vector<vector<string>> accountsMerge(vector<vector<string>>& accounts) {
        AccountIndex index;
        for (auto& acc : accounts) {
            if (acc.size() < 2) throw invalid_argument("each account must be [name, email, ...]");
            vector<string> emails(acc.begin() + 1, acc.end());
            index.add(acc[0], emails);
        }
        return index.snapshot();
    }
};

import { act, view, room } from "./game.mjs?recap=1";
import config from "./config.js";
export function valid(b) {
  if (!/^\d{4}$/.test(b)) return false;
  let m = +b.slice(0, 2),
    d = +b.slice(2);
  return m > 0 && m <= 12 && d > 0 && d <= new Date(2000, m, 0).getDate();
}
export async function connect(code, profile, show, error, transport) {
  if (!transport) {
    if (!config?.databaseURL)
      throw Error("온라인 설정이 필요합니다. 설정 안내를 확인해 주세요.");
    const base = "https://www.gstatic.com/firebasejs/11.10.0/firebase-";
    let [app, auth, db] = await Promise.all(
      ["app", "auth", "database"].map((k) => import(base + k + ".js")),
    );
    let a = app.initializeApp(config),
      login = auth.getAuth(a);
    await login.authStateReady();
    let user = login.currentUser || (await auth.signInAnonymously(login)).user;
    transport = { db, client: db.getDatabase(a), id: user.uid };
  }
  let { db, client, id } = transport;
  let create = !code;
  if (create)
    code = Array.from(
      crypto.getRandomValues(new Uint8Array(7)),
      (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32],
    ).join("");
  let root = db.ref(client, "rooms/" + code),
    at = (k) => db.child(root, k);
  let payload = (s) =>
    Object.fromEntries([
      ["state", JSON.stringify(s)],
      ...s.players
        .filter((p) => !p.bot)
        .map((p) => ["views/" + p.id, JSON.stringify(view(s, p.id))]),
    ]);
  if (create) {
    let s = room({ ...profile, id });
    await db.set(root, {
      host: id,
      created: db.serverTimestamp(),
      state: JSON.stringify(s),
      views: { [id]: JSON.stringify(view(s, id)) },
    });
  }
  let host = (await db.get(at("host"))).val();
  if (!host) throw Error("방 코드를 확인해 주세요.");
  let stops = [],
    rev = -1,
    closed = false;
  if (host === id) {
    let chain = Promise.resolve();
    stops.push(
      db.onChildAdded(
        at("inbox"),
        (snap) => {
          chain = chain
            .then(async () => {
              if (closed) return;
              let raw = (await db.get(at("state"))).val();
              if (!raw) return;
              let s = JSON.parse(raw),
                m = snap.val(),
                updates = { ["inbox/" + snap.key]: null };
              let member = s.players.some((p) => p.id === m.id);
              if (
                m.move === "leave" &&
                member &&
                m.id !== host &&
                s.phase === "lobby"
              ) {
                s.players = s.players.filter((p) => p.id !== m.id);
                s.rev++;
                updates["views/" + m.id] = null;
                return db.update(root, Object.assign(updates, payload(s)));
              }
              if (m.move === "join" && member) return db.update(root, updates);
              if (
                m.move === "join"
                  ? valid(m.birth) && m.name?.trim()
                  : member && m.rev === (s.phase === "play" ? s.batch : s.rev)
              ) {
                if (act(s, { name: m.name, birth: m.birth, id: m.id }, m.move))
                  Object.assign(updates, payload(s));
              }
              if (!member && !updates.state)
                updates["views/" + m.id] = JSON.stringify({
                  error: "이미 시작했거나 가득 찬 방입니다.",
                });
              if (!closed) await db.update(root, updates);
            })
            .catch(error);
        },
        error,
      ),
    );
  }
  function send(move) {
    return db.push(at("inbox"), { ...profile, id, rev, move }).catch(error);
  }
  stops.push(
    db.onValue(
      at("views/" + id),
      (snap) => {
        if (!snap.exists()) {
          if (rev >= 0) error(Error("방이 종료되었습니다."));
          return;
        }
        let v = JSON.parse(snap.val());
        if (v.error) return error(Error(v.error));
        rev = v.phase === "play" ? v.batch : v.rev;
        show(v, code);
      },
      error,
    ),
  );
  if (!create && host !== id) await send("join");
  return {
    send,
    async close(remove) {
      closed = true;
      stops.forEach((f) => f());
      if (!remove && host !== id) await send("leave");
      if (remove && host === id) await db.remove(root);
    },
  };
}

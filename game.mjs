export const names =
  "돌멩이 플랑크톤 새우 멸치 꽁치 고등어 날치 방어 참치 황새치 대왕오징어".split(
    " ",
  );
export const deck = ["c", "d"]
  .flatMap((s) => Array.from({ length: 13 }, (_, i) => s + i))
  .concat("sc sd sb o0 o1 o2 t0 t1 t2 w".split(" "));
export const num = (c) => /^[cd]/.test(c);
export const val = (c) => (+c.slice(1) > 10 ? 0 : +c.slice(1));
export const color = (c) => (num(c) ? c[0] : c[0] == "s" ? c[1] : "b");
export const label = (c) =>
  num(c) ? names[val(c)] : { s: "상어", w: "고래", o: "문어", t: "해일" }[c[0]];
const pick = (n) => Math.floor(Math.random() * n);
export function deal(n, d) {
  if (!d) {
    d = [...deck];
    for (let i = d.length - 1; i; i--) {
      let j = pick(i + 1);
      [d[i], d[j]] = [d[j], d[i]];
    }
  }
  let hands = Array.from({ length: n }, () => d.splice(0, 5));
  for (let h of hands)
    while (
      d.length &&
      h.filter(num).length < h.filter((c) => c.startsWith("o")).length
    ) {
      let c = d.shift();
      if (num(c)) h.push(c);
    }
  return hands;
}
export function first(players, date = new Date()) {
  let today = (date.getMonth() + 1) * 100 + date.getDate();
  let diff = players.map((p) => (+p.birth - today + 1300) % 1300);
  return diff.indexOf(Math.min(...diff));
}
export function current(hands, start) {
  for (let j = 0; j < hands.length; j++) {
    let i = (start + j) % hands.length,
      h = hands[(i + 1) % hands.length];
    hands[i].push(...h.splice(pick(h.length), 1));
  }
}
const group = (a, k) =>
  a.map((c, i) => (c[0] == k ? i : -1)).filter((i) => i >= 0);
const triple = (a) =>
  ["o", "s", "t"].map((k) => group(a, k)).find((g) => g.length == 3);
// 주먹, 가위, 보 순서
function duel(a, [i, j]) {
  return j == null || (+a[i][1] + 1) % 3 == +a[j][1] ? i : j;
}
export function order(a, blocked = []) {
  if (triple(a)) return [];
  let g = group(a, "o").filter((i) => !blocked.includes(i));
  return g.length == 2 && duel(a, g) == g[0] ? g.reverse() : g;
}
export function judge(a, changes = {}) {
  let g = triple(a);
  if (g)
    return {
      points: a.map((_, i) => (g.includes(i) ? 0 : 5)),
      why: "같은 특수 카드 3장",
    };
  let b = a.map((c, i) => changes[i] || c),
    ts = group(a, "t"),
    w = a.indexOf("w"),
    win,
    why;
  if (ts.length > 1 || (ts.length && (w >= 0 || Object.keys(changes).length))) {
    win = duel(a, ts);
    why = "해일 발동";
  } else if (w >= 0 && !ts.length && b.every((c) => !num(c) || val(c) != 0)) {
    win = w;
    why = "고래 승리";
  } else {
    let vs = b.map((c) => (num(c) ? val(c) : null));
    let unique = vs.filter(
      (v) => v != null && vs.indexOf(v) == vs.lastIndexOf(v),
    );
    win = vs.indexOf((ts.length ? Math.min : Math.max)(...unique));
    why =
      win < 0
        ? "단독 숫자 없음"
        : ts.length
          ? "해일 · 가장 작은 단독 숫자"
          : "가장 큰 단독 숫자";
  }
  if (win >= 0) {
    let shark = a.indexOf("s" + color(b[win]));
    if (shark >= 0) {
      win = shark;
      why = "같은 색 상어가 가로챘어요";
    }
  }
  return {
    points: a.map((c, i) => (i == win ? { s: 3, t: 2, w: 2 }[c[0]] || 1 : 0)),
    why,
  };
}
export function room(p) {
  return { players: [p], phase: "lobby", rev: 0 };
}
function begin(s) {
  if (s.turn === 3) {
    s.turn = 0;
    s.round++;
    s.hands = deal(s.players.length);
  }
  s.turn++;
  s.batch = s.rev + 1;
  Object.assign(s, {
    phase: "play",
    plays: {},
    changes: {},
    blocked: [],
    queue: [],
    result: null,
  });
}
export function legal(s, i) {
  let h = s.hands?.[i] || [];
  if (s.phase == "change" && s.queue[0] == i) return h.filter(num);
  if (s.phase != "play" || s.plays[i]) return [];
  return h.some(num) || h.every((c) => c[0] == "o")
    ? h
    : h.filter((c) => c[0] != "o");
}
const botNames = ["해초", "진주", "파도", "산호", "소라"];
export function act(s, p, move) {
  if (!step(s, p, move)) return false;
  // Finish all pending bot actions before publishing one snapshot to Firebase.
  for (;;) {
    const i = s.players.findIndex((q, j) => q.bot && legal(s, j).length);
    if (i < 0) return true;
    const bot = s.players[i],
      v = view(s, bot.id);
    let choices = v.allowed;
    if (v.phase === "change") {
      // Only evaluate visible cards. A face-down shark has no known color.
      const wins = choices.filter(
        (c) => judge(v.cards, { ...v.changes, [i]: c }).points[i],
      );
      if (wins.length) choices = wins;
    }
    if (!step(s, bot, choices[pick(choices.length)]))
      throw Error("봇 카드 선택 오류");
  }
}
function step(s, p, move) {
  let i = s.players.findIndex((x) => x.id === p.id),
    n = s.players.length;
  if (i === 0 && s.phase === "lobby" && move === "addbot" && n < 6) {
    const k = botNames.findIndex(
      (_, j) => !s.players.some((q) => q.id === "bot-" + j),
    );
    const date = new Date(Date.UTC(2025, 0, 1 + pick(365)));
    s.players.push({
      id: "bot-" + k,
      bot: true,
      name: botNames[k],
      birth: date.toISOString().slice(5, 10).replace("-", ""),
    });
  } else if (
    i === 0 &&
    s.phase === "lobby" &&
    /^drop[1-5]$/.test(move) &&
    s.players[+move[4]]?.bot
  ) {
    s.players.splice(+move[4], 1);
  } else if (move == "join" && s.phase == "lobby" && i < 0 && n < 6)
    s.players.push(p);
  else if (
    move == "start" &&
    i === 0 &&
    n >= 3 &&
    ["lobby", "end"].includes(s.phase)
  ) {
    Object.assign(s, {
      round: 0,
      turn: 3,
      scores: s.players.map(() => 0),
      eligible: s.players.map((_, j) => j),
    });
    begin(s);
  } else if (move == "next" && i === 0 && s.phase == "result") {
    if (s.turn == 3 && s.round >= 5) {
      let best = Math.max(...s.eligible.map((j) => s.scores[j]));
      s.eligible = s.eligible.filter((j) => s.scores[j] == best);
      if (s.eligible.length == 1) s.phase = "end";
    }
    if (s.phase != "end") begin(s);
  } else if (legal(s, i).includes(move)) {
    let h = s.hands[i];
    h.splice(h.indexOf(move), 1);
    if (s.phase == "play") {
      s.plays[i] = move;
      if (move[0] == "o" && !h.some(num)) s.blocked.push(i);
      if (Object.keys(s.plays).length == n) {
        s.queue = order(Object.values(s.plays), s.blocked);
        s.phase = "change";
      }
    } else {
      s.changes[i] = move;
      s.queue.shift();
    }
    if (s.phase == "change" && !s.queue.length) {
      s.phase = "result";
      let r = (s.result = judge(Object.values(s.plays), s.changes));
      s.scores = s.scores.map((v, j) => v + r.points[j]);
      if (!r.points.some(Boolean) && s.turn < 3) {
        r.start = first(s.players);
        current(s.hands, r.start);
      }
    }
  } else return false;
  s.rev++;
  return true;
}
export function view(s, id) {
  let i = s.players.findIndex((p) => p.id == id);
  let { hands, players, plays, ...rest } = s;
  return {
    ...rest,
    i,
    players: players.map((p) => p.name),
    bots: players.map((p) => !!p.bot),
    hand: hands?.[i] || [],
    allowed: legal(s, i),
    cards: players.map((_, j) => {
      let c = plays?.[j];
      return !c
        ? ""
        : s.phase == "play"
          ? "?"
          : s.phase == "change" && c.startsWith("s")
            ? "s"
            : c;
    }),
  };
}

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
  return roundDeal(n, d).hands;
}
function roundDeal(n, d) {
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
  return { hands, pile: d };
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
    Object.assign(s, roundDeal(s.players.length));
  }
  s.leader = s.nextLeader ?? null;
  s.nextLeader = null;
  s.noLeadCard = false;
  s.drew = false;
  if (s.leader != null && !s.hands[s.leader].some(num)) {
    while (s.pile?.length) {
      const c = s.pile.shift();
      if (num(c)) {
        s.hands[s.leader].push(c);
        s.drew = true;
        break;
      }
    }
    // With no qualifying card left, resume simultaneous play.
    if (!s.drew) {
      s.leader = null;
      s.noLeadCard = true;
    }
  }
  s.turn++;
  s.batch = s.rev + 1;
  Object.assign(s, {
    phase: s.leader == null ? "play" : "lead",
    plays: {},
    changes: {},
    blocked: [],
    queue: [],
    result: null,
  });
}
export function legal(s, i) {
  let h = s.hands?.[i] || [];
  if (s.phase === "lead")
    return i === s.leader ? h.filter((c) => num(c) || c.startsWith("o")) : [];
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
      champion: null,
      nextLeader: null,
      tied: false,
    });
    begin(s);
  } else if (move == "next" && i === 0 && s.phase == "result") {
    begin(s);
  } else if (legal(s, i).includes(move)) {
    let h = s.hands[i];
    h.splice(h.indexOf(move), 1);
    if (s.phase === "lead") {
      s.phase = "play";
      s.batch = s.rev + 1;
    }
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
      const high = Math.max(...s.scores);
      s.tied =
        high > 10 && s.scores.indexOf(high) !== s.scores.lastIndexOf(high);
      if (high > 10 && !s.tied) {
        s.phase = "end";
        s.champion = s.scores.indexOf(high);
      } else {
        const winner = r.points.findIndex(Boolean);
        s.nextLeader =
          winner < 0 || triple(Object.values(s.plays))
            ? null
            : winner === s.leader
              ? (winner + n - 1) % n
              : winner;
      }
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
  let { hands, players, plays, pile, ...rest } = s;
  return {
    ...rest,
    blocked: s.phase === "play" ? [] : s.blocked,
    i,
    players: players.map((p) => p.name),
    bots: players.map((p) => !!p.bot),
    hand: hands?.[i] || [],
    allowed: legal(s, i),
    cards: players.map((_, j) => {
      let c = plays?.[j];
      return !c
        ? ""
        : s.phase == "play" && j !== s.leader
          ? "?"
          : s.phase == "change" && c.startsWith("s")
            ? "s"
            : c;
    }),
  };
}

// Build the recap from the revealed table only. Reuse the actual adjudicator
// with shark colors masked to identify who led before the final reveal.
export function explain(v, names = v.players) {
  if (!["result", "end"].includes(v.phase) || !v.result) return [];
  const { cards: a, changes, blocked, result: r } = v;
  const lines = [];
  const add = (title, text) => lines.push([title, text]);
  const suit = (c) => ({ c: "산호", d: "심연", b: "검정" })[color(c)];
  const fish = (c) => suit(c) + " " + val(c) + " " + label(c);
  const hand = (c) => ["주먹", "가위", "보"][c[1]];
  const b = a.map((c, i) => changes[i] || c);
  const trio = triple(a);
  if (trio) {
    const kind = label(a[trio[0]]);
    add(
      "세 장 동시",
      `${kind} 카드 3장이 한꺼번에 나와 바로 판정했어요. ${a.length === 3 ? "세 명 모두 같은 종류를 내서 무효예요." : "이 카드를 내지 않은 사람만 각 5점을 받아요."}`,
    );
  } else {
    for (const i of blocked)
      add(
        "변신 실패",
        `${names[i]} 님은 바꿀 숫자가 없어 문어를 뒤집었어요. 이 문어는 판정에서 빠져요.`,
      );
    const oct = order(a, blocked);
    for (const i of oct) {
      const turn =
        oct.length === 2
          ? i === oct[0]
            ? "가위바위보에서 져서 먼저 "
            : "상대의 변신을 보고 "
          : "";
      add(
        "문어 변신",
        `${names[i]} 님의 문어(${hand(a[i])})가 ${turn}${fish(b[i])} 카드로 변신했어요.`,
      );
    }
    const before = judge(
      a.map((c) => (c.startsWith("s") ? "s" : c)),
      changes,
    );
    const lead = before.points.findIndex(Boolean);
    const waves = group(a, "t"),
      sharks = group(a, "s");
    if (waves.length === 2) {
      const loser = waves.find((i) => i !== lead);
      add(
        "해일 대결",
        `해일 두 장이 만나 발동했어요. ${names[lead]} 님의 ${hand(a[lead])} 카드가 ${names[loser]} 님의 ${hand(a[loser])} 카드를 이겼어요.`,
      );
    } else if (lead >= 0 && a[lead].startsWith("t")) {
      add(
        "해일 발동",
        `${a.includes("w") ? "고래가 함께 나와" : "변신 전 문어도 특수 카드로 세기 때문에"} ${names[lead]} 님의 해일이 숫자보다 앞서요.`,
      );
    } else if (lead >= 0 && a[lead] === "w") {
      add(
        "고래 판정",
        `해일도 돌멩이도 없어서 ${names[lead]} 님의 고래가 앞서요. 숫자가 아무리 커도 고래를 이길 수 없어요.`,
      );
    } else {
      if (waves.length)
        add(
          "해일 불발",
          "다른 해일이나 고래, 변신 가능한 문어가 없어서 가장 작은 단독 숫자를 찾아요.",
        );
      if (a.includes("w"))
        add(
          "고래 실패",
          `${names[b.findIndex((c) => num(c) && val(c) === 0)]} 님의 돌멩이(0)가 고래를 막았어요.`,
        );
      const counts = new Map();
      b.forEach((c, i) => {
        if (num(c))
          counts.set(val(c), [...(counts.get(val(c)) || []), names[i]]);
      });
      const ranked = [...counts].sort(([x], [y]) =>
        waves.length ? x - y : y - x,
      );
      for (const [n, who] of ranked) {
        if (who.length === 1) break;
        add(
          "중복 탈락",
          `${who.join(", ")} 님이 낸 ${n} 카드가 ${who.length}장이라 모두 빠져요.`,
        );
      }
      if (lead < 0)
        add(
          "무효판",
          "이길 숫자가 남지 않았어요." +
            (sharks.length ? " 상어도 가로챌 승리가 없어요." : ""),
        );
      else {
        const rank = waves.length ? "작은" : "큰";
        const remaining = ranked[0][0] === val(b[lead]) ? "" : "남은 숫자 중 ";
        const outcome = sharks.length ? "앞서요." : "승리했어요.";
        add(
          sharks.length ? "숫자 비교" : "승리",
          `${remaining}가장 ${rank} ${val(b[lead])} 카드는 ${names[lead]} 님의 ${fish(b[lead])} 한 장뿐이라 ${outcome}`,
        );
      }
    }
    if (lead >= 0 && sharks.length) {
      const winner = r.points.findIndex(Boolean),
        shade = suit(b[lead]);
      add(
        "상어 공개",
        sharks.includes(winner)
          ? `${names[winner]} 님의 ${shade} 상어가 ${names[lead]} 님의 카드와 같은 색이라 승리를 가로채고 3점을 받아요.`
          : `공개된 상어(${sharks.map((i) => suit(a[i])).join(" · ")}) 중 ${shade} 상어가 없어 ${names[lead]} 님이 그대로 이겨요.`,
      );
    }
  }
  if (!r.points.some(Boolean))
    add(
      "해류",
      r.start == null
        ? "세 번째 판이라 해류 없이 라운드를 마쳐요."
        : `생일 순서에 따라 ${names[r.start]} 님부터 왼쪽 손패에서 한 장씩 무작위로 뽑았어요.`,
    );
  return lines;
}

import {
  explain,
  room,
  act,
  view,
  color,
  label,
  val,
  num,
} from "./game.mjs?lead=1";
// Keep the first screen independent of online transport and Firebase.
function valid(b) {
  if (!/^\d{4}$/.test(b)) return false;
  const m = +b.slice(0, 2), d = +b.slice(2);
  return m > 0 && m <= 12 && d > 0 && d <= new Date(2000, m, 0).getDate();
}
const $ = (q) => document.querySelector(q),
  app = $("main");
let session,
  code = new URLSearchParams(location.search).get("room")?.toUpperCase() || "";
if (!/^[A-Z2-9]{7}$/.test(code)) code = "";
function modal(html) {
  $("article").innerHTML = html;
  $("dialog").showModal();
}
$("#dismiss").onclick = () => $("dialog").close();
const guideCards = [
  [
    "fish",
    "숫자 카드",
    "산호 · 심연",
    1,
    "같은 숫자는 모두 제외해요. 남은 숫자 중 가장 큰 수가 이겨요. 돌멩이는 0이에요.",
  ],
  [
    "oct",
    "문어",
    "검정",
    1,
    "카드 공개 후 손에 있는 숫자 카드로 변신해요. 문어가 두 장이면 가위바위보에서 진 쪽이 먼저 변신해요. 변신한 카드의 색을 따라요.",
  ],
  [
    "wave",
    "해일",
    "검정",
    2,
    "다른 해일, 고래, 변신한 문어가 있으면 해일이 이겨요. 해일이 두 장이면 가위바위보로 승자를 정해요. 해일이 발동하지 않으면 겹치지 않은 가장 작은 숫자가 이겨요.",
  ],
  [
    "whale",
    "고래",
    "검정",
    2,
    "상어를 빼고 나머지가 모두 1~10이면 고래가 이겨요. 문어는 변신한 숫자로 봐요. 돌멩이(0)가 있으면 고래는 실패하고, 해일이 있으면 해일이 이겨요.",
  ],
  [
    "shark",
    "상어",
    "산호 · 심연 · 검정",
    3,
    "제출한 상어의 색은 마지막에 공개해요. 이긴 카드와 색이 같으면 상어가 승리를 빼앗아요. 검정 상어는 고래와 해일의 승리를 빼앗을 수 있어요.",
  ],
];
$("#rules").onclick = () => {
  const cards = guideCards
    .map(
      ([icon, title, suits, points, body]) =>
        `<section><h3><svg aria-hidden="true"><use href="#${icon}"/></svg>${title}<small>${suits}</small><span>${points}점</span></h3><p>${body}</p></section>`,
    )
    .join("");
  modal(`<div class="guide"><h2>게임 방법</h2>
<p>각자 5장씩 받고 한 판에 1장씩 내요. 3판마다 다시 섞어 나눠요. <b>10점을 넘으면 즉시 승리</b>해요. 정확히 10점이면 계속해요.</p>
<section><h3>선과 카드 제출</h3>
<p>첫 판과 무효판·같은 특수 카드 3장 직후에는 모두 동시에 내요. 그 외에는 직전 승자가 선이에요. 선이 이기면 오른쪽 사람(입장순 직전)이 다음 선이에요. 라운드가 바뀌어도 이어져요.</p>
<p>선은 숫자나 문어를 먼저 공개해요. 나머지는 그 카드를 보고 동시에 내요. 문어는 모두 낸 뒤 변신해요.</p>
<p>선에게 숫자가 없으면 남은 더미에서 숫자가 나올 때까지 뽑고, 중간에 나온 특수 카드는 버려요.</p></section>
<p>카드 위쪽의 표시가 같으면 같은 색이에요. 문어는 변신한 숫자 카드의 색을 따라요.</p><div class="suit-key"><b>● 산호</b><b>▲ 심연</b><b>◆ 검정</b></div><p>검정 상어는 검정 표시가 있는 고래와 해일의 승리를 빼앗아요.</p>
${cards}
<section><h3>같은 특수 카드 3장</h3>
<p>문어 3장, 해일 3장, 상어 3장 중 하나가 나오면 다른 판정보다 먼저 적용해요.</p>
<p><strong class="accent">3인 게임 · 무효판</strong><br>세 명이 모두 같은 종류를 냈으므로 전원 0점이에요.</p>
<p><strong class="accent">4~6인 게임 · 나머지만 각 5점</strong><br>그 카드를 낸 세 명은 0점이고, 다른 사람만 5점씩 받아요.</p></section>
<section><h3>무효판과 해류</h3><p>승자가 없으면 다음 생일이 가장 가까운 사람부터 입장순으로 왼쪽 사람의 손패에서 1장씩 무작위로 뽑아요. 세 번째 판에는 해류가 없어요.</p></section>
<section><h3>여러 명이 10점을 넘으면</h3><p>같은 판에 여러 명이 10점을 넘으면 최고점이 이겨요. 최고점이 같으면 한 판 더 진행해요.</p></section>
<a href="rules.pdf?lead=1" target="_blank">전체 룰카드와 판정 예시 보기 ↗</a></div>`);
  $("dialog").scrollTop = 0;
};
function card(c) {
  if (!c || c === "?")
    return '<div class="slot">' + (c ? "✓ 제출 완료" : "선택 중") + "</div>";
  let k = c[0],
    icon =
      { s: "shark", o: "oct", t: "wave", w: "whale" }[k] ||
      (val(c) ? "fish" : "stone");
  const face = c === "s" ? "unknown" : color(c);
  const suit = { c: "● 산호", d: "▲ 심연", b: "◆ 검정", unknown: "? 비공개" }[
    face
  ];
  const rank = num(c)
    ? val(c)
    : "ot".includes(k)
      ? ["주먹", "가위", "보"][c[1]]
      : "";
  return `<span class="card ${face}${k === "s" ? " shark" : ""}" aria-label="${suit.slice(2)} ${rank} ${label(c)}">
    <span class="card-top">${"ot".includes(k) ? `<span class="gesture">${rank}</span>` : ""}<span class="suit">${suit}</span></span>
    <svg aria-hidden="true"><use href="#${icon}"/></svg>
    <b>${num(c) ? `<strong>${rank}</strong>` : ""}${label(c)}</b></span>`;
}
function home() {
  app.innerHTML = `<div class="home"><section class="hero"><h1>ODD <span>FISH</span></h1><p>무리에 섞이면 삼켜진다. 홀로 헤엄쳐라!</p>
<div class="fan">${card("c7") + card("o0") + card("d9")}</div><div class="meta">3–6명　·　약 25분　·　11점 이상 승리</div></section>
<form class="panel"><h2>게임 시작</h2><nav><button type="button" id="create">방 만들기</button><button type="button" id="join">방 참가</button></nav>
<label>닉네임<input id="nick" maxlength="12" placeholder="이름을 입력하세요" autocomplete="nickname" required></label>
<label>생일 <small>· 해류 순서 결정</small><input id="birth" inputmode="numeric" maxlength="4" placeholder="월일 4자리 (예시 0315)" required></label>
<label id="invite">방 코드<input id="code" maxlength="7" placeholder="7자리 코드" value="${code}"></label>
<button class="primary" id="go"></button><button id="practice" type="button">혼자 연습하기</button></form></div>`;
  let joining;
  function tab(j) {
    joining = j;
    $("#join").className = j ? "on" : "";
    $("#create").className = j ? "" : "on";
    $("#invite").hidden = !j;
    $("#go").textContent = j ? "방 참가하기　→" : "방 만들기　→";
  }
  tab(!!code);
  let last = localStorage.getItem("odd-room");
  if (!code && /^[A-Z2-9]{7}$/.test(last))
    $("form").insertAdjacentHTML(
      "beforeend",
      '<p style="text-align:center"><a href="?room=' +
        last +
        '">최근 방 다시 열기 · ' +
        last +
        "</a></p>",
    );
  $("#join").onclick = () => tab(true);
  $("#create").onclick = () => tab(false);
  $("#practice").onclick = () =>
    practice({
      id: "me",
      name: $("#nick").value.trim() || "플레이어",
      birth: valid($("#birth").value) ? $("#birth").value : "0101",
    });
  $("form").onsubmit = (e) => {
    e.preventDefault();
    let profile = { name: $("#nick").value.trim(), birth: $("#birth").value };
    if (!profile.name || !valid(profile.birth))
      return modal("이름과 실제 월일 4자리를 입력하세요.");
    code = joining ? $("#code").value.trim().toUpperCase() : "";
    if (joining && !/^[A-Z2-9]{7}$/.test(code))
      return modal("방 코드를 확인해 주세요.");
    online(profile);
  };
}
function fail(e) {
  modal(
    `<h2>연결 확인</h2><p id="error"></p><a href="./">처음으로</a> · <a href="setup.html" target="_blank">설정 안내</a>`,
  );
  $("#error").textContent = e.message;
}
async function online(p) {
  app.innerHTML =
    '<p class="center">방장과 연결 중… <a href="./">돌아가기</a></p>';
  try {
    const { connect } = await import("./net.mjs?lead=1");
    session = await connect(
      code,
      p,
      (v, c) => {
        code = c;
        history.replaceState(null, "", "?room=" + c);
        sessionStorage.setItem("odd-" + c, JSON.stringify(p));
        localStorage.setItem("odd-room", c);
        render(v);
      },
      fail,
    );
  } catch (e) {
    home();
    fail(e);
  }
}
function practice(p) {
  let s = room(p);
  for (let j = 0; j < 3; j++) act(s, p, "addbot");
  session = {
    send(m) {
      if (!act(s, p, m)) return;
      render(view(s, "me"), true);
    },
  };
  session.send("start");
}
let revealTimer;
function render(v, solo = false, revealed = false) {
  clearTimeout(revealTimer);
  // Show the same face-down shark even if no octopus needed a turn.
  if (
    !revealed &&
    ["result", "end"].includes(v.phase) &&
    v.result &&
    v.cards.some((c) => c.startsWith("s"))
  ) {
    const finalView = v;
    revealTimer = setTimeout(() => render(finalView, solo, true), 1600);
    v = {
      ...v,
      phase: "reveal",
      result: null,
      cards: v.cards.map((c) => (c.startsWith("s") ? "s" : c)),
      scores: v.scores.map((score, j) => score - v.result.points[j]),
    };
  }
  let { players, i, phase, queue, result: r, scores } = v,
    host = i === 0;
  let names = players.map(
    (name, j) =>
      (v.bots?.[j] ? "🤖 " : "") +
      name.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
      (j == i ? " (나)" : ""),
  );
  let bar = `<div class="bar"><b>${solo ? "연습 모드" : code}　${v.round ? "R " + v.round + "　·　" + v.turn + " / 3판" : ""}</b><button id="exit">${host && !solo ? "방 종료" : "나가기"}</button></div>`;
  let action = (m, t) =>
    host
      ? `<button class="primary" data-m="${m}">${t}</button>`
      : "방장을 기다리는 중…";
  if (phase === "lobby") {
    app.innerHTML =
      bar +
      `<section class="panel center"><small>초대 코드</small><h2 class="code">${code}</h2><button id="copy">초대 링크 복사</button><h3>참가자 ${names.length} / 6</h3>${names.map((n, j) => `<div class="lobby-seat"><span>${n}</span>${!j ? "<small>방장</small>" : v.bots?.[j] && host ? `<button data-m="drop${j}" aria-label="${n} 봇 빼기">빼기</button>` : ""}</div>`).join("")}
${host ? `<button class="add-bot" data-m="addbot" ${names.length === 6 ? "disabled" : ""}>＋ 자동플레이 봇 추가</button><small style="display:block">봇을 포함해 3~6명으로 시작할 수 있어요.</small>` : ""}
<p>방장은 게임이 끝날 때까지 이 창을 열어 두세요.</p>${names.length >= 3 ? action("start", "게임 시작") : "3명 이상 모이면 시작할 수 있어요."}</section>`;
    $("#copy").onclick = async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        $("#copy").textContent = "복사 완료";
      } catch {
        prompt("초대 링크", location.href);
      }
    };
  } else if (phase === "end" && !r) {
    app.innerHTML =
      bar +
      `<section class="panel center"><h2>🏆 ${names[v.eligible[0]]} 우승!</h2>${names.map((name, j) => "<p>" + name + "　" + scores[j] + "점</p>").join("")}${action("start", "한 게임 더")}</section>`;
  } else {
    let msg =
      phase === "lead"
        ? i === v.leader
          ? "선입니다 · 숫자나 문어를 먼저 내세요"
          : names[v.leader] + " 님이 먼저 카드를 내요"
        : phase === "play"
          ? v.cards[i]
            ? "제출 완료 · 다른 사람을 기다려요"
            : v.leader != null
              ? "선의 카드를 보고 한 장을 내세요"
              : "낼 카드를 선택하세요"
          : phase === "change"
            ? queue[0] === i
              ? "문어를 바꿀 숫자를 고르세요"
              : names[queue[0]] + " 님이 문어 변신 중"
            : phase === "reveal"
              ? "잠시 후 상어 색을 공개합니다"
              : r.why;
    const recap = r
      ? `<section class="recap" aria-label="이번 판 해설"><h3>이번 판 해설</h3><ol>${explain(
          v,
          names,
        )
          .map(([title, line]) => `<li><b>${title}</b> ${line}</li>`)
          .join("")}</ol></section>`
      : "";
    const awards = names.flatMap((name, j) =>
      r?.points[j] ? [`<span>${name} <b>+${r.points[j]}점</b></span>`] : [],
    );
    const summary = !r
      ? ""
      : `<div role="status" class="awards ${awards.length ? "" : "draw"}"><strong>${awards.length ? "★ 이번 판 득점" : "무효판 · 득점 없음"}</strong>${awards.join("")}</div>`;
    const seats = names.map((n, j) => {
      const gain = r?.points[j];
      const note =
        phase !== "play" && v.blocked.includes(j)
          ? "뒤집힌 문어"
          : v.changes[j]
            ? "문어 변신"
            : "";
      return `<div class="seat ${gain ? "win" : ""}"><div>${j === v.leader ? '<b class="lead-tag">선</b> ' : ""}${n}</div>
        ${card(v.changes[j] || v.cards[j])}
        <div class="total">${gain ? `<b class="gain">+${gain}점</b>` : ""}누적 ${scores[j]}점</div>
        ${note ? `<small>${note}</small>` : ""}</div>`;
    });
    app.innerHTML =
      bar +
      (phase === "end"
        ? `<div class="finish">🏆 ${names[v.champion]} 우승 · ${scores[v.champion]}점</div>`
        : "") +
      summary +
      `<div class="table">${seats.join("")}</div>
<section class="center">${recap || `<h3 class="accent">${msg}</h3>`}${r && phase !== "end" ? `<p>${v.tied ? "최고점 동점 · 한 판 더<br>" : ""}${v.nextLeader == null ? "다음 판은 모두 동시에 내요" : (v.leader != null && r.points[v.leader] ? "선이 이겨 오른쪽으로 이동 · " : "") + "다음 선은 " + names[v.nextLeader] + " 님이에요"}</p>` : ""}
${phase === "end" ? action("start", "한 게임 더") : r ? action("next", v.turn === 3 ? "다음 라운드" : "다음 판") : ""}
${!r && v.drew && v.leader === i ? "<small>선에게 숫자 카드 1장을 보충했어요.</small>" : ""}
${!r && v.noLeadCard ? "<small>더미에 숫자가 없어 모두 동시에 내요.</small>" : ""}</section>
<h3>내 손패 <small>${v.hand.length}장</small></h3><div class="hand">${v.hand.map((c) => `<button data-m="${c}" ${v.allowed.includes(c) ? "" : "disabled"}>${card(c)}</button>`).join("")}</div>`;
  }
  $("#exit").onclick = async () => {
    if (
      !solo &&
      host &&
      !confirm("모두의 게임을 종료하고 방 데이터를 삭제할까요?")
    )
      return;
    if (
      !solo &&
      !host &&
      phase !== "lobby" &&
      !confirm(
        "게임 중에는 자리가 유지됩니다. 같은 브라우저에서 초대 링크로 다시 접속하세요.",
      )
    )
      return;
    await session.close?.(host);
    if (!solo && host) localStorage.removeItem("odd-room");
    location.href = "./";
  };
  app
    .querySelectorAll("[data-m]")
    .forEach((b) => (b.onclick = () => session.send(b.dataset.m)));
}
let saved = code && sessionStorage.getItem("odd-" + code);
if (saved) online(JSON.parse(saved));
else home();

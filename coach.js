/* Mistake coach: load AFTER the main script in index.html */
(() => {
const SLIP = ['Inaccuracy', ...BAD];
document.head.insertAdjacentHTML('beforeend', `<style>
.deep{margin-top:14px;border-top:1px solid var(--line)}
.deep h3{font-size:15px;margin-top:14px}
.deep ul,.deep ol{padding-left:18px;margin-top:4px}.deep li{margin-top:6px}
#habits button{margin:6px 6px 0 0}
</style>`);

// same position, other side to move
const flip = (fen, c) => { const f = fen.split(' '); f[1] = c; f[3] = '-'; return f.join(' '); };
const other = c => c === 'w' ? 'b' : 'w';
const list = a => a.join(' and ');

// what a move does: the move itself plus the pieces it then attacks
function look(fen, u) {
  if (!u) return null;
  const g = new Chess(fen), m = uci(g, u);
  if (!m) return null;
  const hits = new Chess(flip(g.fen(), m.color)).moves({square: m.to, verbose: true})
    .filter(x => x.captured && x.captured !== 'k' && V[x.captured] > V[m.piece])
    .map(x => `${NAME[x.captured]} on ${x.to}`);
  if (g.in_check()) hits.unshift('king');
  return {m, hits, mate: g.in_checkmate()};
}

function analyseMistake(i) {
  const p = plies[i], a = positions[i].lines[0], b = positions[i + 1].lines[0];
  const s = p.color === 'w' ? 1 : -1, them = p.color === 'w' ? 'Black' : 'White';
  const chance = s > 0 ? win(a.cp) : 1 - win(a.cp);
  const best = look(p.before, p.best), reply = look(p.after, b.pv[0]);
  const what = [], why = [];
  const add = (key, text, rule) => why.push({key, text, rule});
  const inCheck = new Chess(p.before).in_check();

  if (b.mate && b.cp * s < 0) what.push(`${them} now has a forced mate in ${Math.abs(b.mate)}. Your king’s safety mattered more than anything else on the board.`);
  if (a.mate && a.cp * s > 0) what.push(`You had mate in ${Math.abs(a.mate)}, starting with ${best ? best.m.san : 'the top move'}.`);

  const t = p.threat;
  if (t.gain >= 1) {
    const sq = t.move.to, name = NAME[t.move.captured];
    if (sq === p.to) {
      what.push(`Your ${name} moved to ${sq}, where ${t.move.san} wins material.`);
      add('Unsafe squares', `You probably chose ${sq} for what the ${name} could do from there, without counting who attacks and defends that square.`, `Before you let go of a piece, count attackers and defenders on its new square, cheapest attacker first.`);
    } else if (!inCheck && exchange(new Chess(flip(p.before, other(p.color))), sq) > 0) {
      what.push(`Your ${name} on ${sq} was already under threat, and ${p.san} did not deal with it (${t.move.san}).`);
      add('Ignored threats', `The threat was there before you moved. You likely went ahead with your own idea and skipped what their last move was doing.`, `After every opponent move, say what it attacks, including what it uncovered, before looking at your own ideas.`);
    } else {
      what.push(`${p.san} left your ${name} on ${sq} exposed to ${t.move.san}.`);
      add('Abandoned defences', `The problem is away from where you moved. You likely watched ${p.to} and not what leaving ${p.from} stopped protecting or opened up.`, `Ask what your piece is doing where it stands now: what it guards and which lines it blocks.`);
    }
  }
  if (reply && reply.hits.length > 1) what.push(`${them}’s reply ${reply.m.san} attacks your ${list(reply.hits)} at once. You can’t save everything.`);
  else if (reply && reply.hits[0] === 'king') what.push(`${them} gets ${reply.m.san} with check, so you must answer it before doing anything else.`);
  if (reply && reply.m.piece === 'n' && reply.hits.length) add('Knight tricks', `Their reply is a knight jump, which is easy to miss because it doesn’t travel along a line.`, `For each enemy knight, picture every square it reaches in one jump, especially ones hitting your king or queen.`);

  if (best && best.m.san !== p.san) {
    const m = best.m, dist = Math.max(Math.abs(m.from.charCodeAt(0) - m.to.charCodeAt(0)), Math.abs(m.from[1] - m.to[1]));
    if (best.mate) what.push(`${m.san} was checkmate on the spot.`);
    else if (best.hits.length > 1) what.push(`${m.san} attacked your opponent’s ${list(best.hits)} together.`);
    else if (m.captured) what.push(`${m.san} took the ${NAME[m.captured]} on ${m.to}.`);
    else what.push(`${m.san} was the move: it ${ideas(m, p.before)}.`);
    if ((m.to[1] - m.from[1]) * s < 0 && m.piece !== 'p') add('Backward moves', `${m.san} goes backwards. Players tend to scan forwards, so retreats and regroupings get skipped.`, `For each of your pieces, check its backward squares too.`);
    if (dist >= 4) add('Long-range moves', `${m.san} crosses much of the board, so it was probably outside the area you were focused on.`, `Trace your bishops, rooks and queen to the far end of every open line.`);
    if (!m.captured && !/[+#]/.test(m.san)) add('Quiet moves', `The best move neither captures nor checks, so nothing about it grabs your attention.`, `Once you’ve looked at checks and captures, find your worst-placed piece and one quiet move that improves it.`);
  }

  if (p.san.includes('+')) add('Automatic checks', `You gave a check. Checks feel forceful, which makes it tempting to play them without asking what comes next.`, `Only check if the position is still good after their best escape.`);
  if (p.captured) add('Grabbing material', `Taking the ${NAME[p.captured]} looked like an easy gain and may have ended your search early.`, `When a capture looks free, ask why they allowed it and find their strongest reply.`);
  if (p.flag === 'Time trouble') add('Time trouble', `You had ${Math.round(p.clock)}s left, too little to check properly.`, `Spend less on obvious moves early so you keep a reserve for the end.`);
  else if (p.flag === 'Played too fast') add('Moving too fast', `You spent ${Math.round(p.spent)}s on this move.`, `Sit on your first idea and look for one other candidate before playing it.`);
  if (chance >= .75) add('Relaxing when ahead', `You were winning here. It’s common to stop checking for counterplay at that point.`, `When ahead, first ask what their only chance is, then stop it.`);
  else if (chance <= .25) add('Giving up when behind', `You were already in trouble, which often leads to hopeful moves.`, `Look for the move that makes them work hardest, not the one that only wins if they blunder.`);
  if (i && ['Mistake', 'Blunder'].includes(plies[i - 1].grade)) add('Missing their mistake', `${them} had just slipped. It’s easy to carry on with your plan instead of checking what changed.`, `After a surprising move, stop and look for a way to punish it.`);

  if (!what.length) {
    if (p.piece === 'k' && !/[kq]/.test(p.flags) && p.n < 25) what.push('The king move gave up safety or castling options early.');
    else if (p.piece === 'q' && p.n <= 8) what.push('The early queen move gives your opponent targets to develop against.');
    else if (i > 1 && plies[i - 2].to === p.from && p.n <= 12) what.push('You moved the same piece twice while others were still undeveloped.');
    else if (p.piece === 'n' && /[ah]/.test(p.to[0])) what.push('A knight on the edge controls few squares.');
    else what.push('No material falls at once. The cost is positional: activity, king safety or pawn structure.');
  }
  if (!why.length) add('Planning', `There’s no simple tactic here, so this was likely a plan or judgement error.`, `Compare at least two candidate moves and ask which piece each one improves.`);
  return {what, why: why.slice(0, 3), reply: sanLine(p.after, b.pv, 5)};
}

const baseExplain = explain;
explain = i => {
  let h = baseExplain(i);
  if (!SLIP.includes(plies[i].grade)) return h;
  const d = analyseMistake(i);
  return h + `<div class="deep">
<h3>What you missed</h3><ul>${d.what.map(x => `<li>${x}</li>`).join('')}</ul>
${d.reply.length ? `<p style="color:var(--mute);margin-top:6px">How it can unfold: ${d.reply.join(' ')}</p>` : ''}
<h3>Why you likely missed it</h3><ul>${d.why.map(x => `<li><b>${x.key}.</b> ${x.text}</li>`).join('')}</ul>
<h3>Next time</h3><ul>${d.why.map(x => `<li>${x.rule}</li>`).join('')}</ul>
<h3>Before every move</h3><ol><li>What did their last move change?</li><li>What checks, captures and threats do I have?</li><li>After my move, what checks, captures and threats do they have?</li></ol>
<button data-practice="${i}" style="margin-top:12px">Practise this position</button></div>`;
};
$id('coach').addEventListener('click', e => {
  const b = e.target.closest('[data-practice]');
  if (!b) return;
  const p = plies[+b.dataset.practice];
  startQuiz([{fen: p.before, best: p.best, ok: p.ok, played: p.san}]);
});

// recurring causes across the whole game
const panel = document.createElement('div');
panel.className = 'panel t-review'; panel.id = 'habits';
$id('coach').after(panel);
const baseMoments = moments;
moments = () => {
  baseMoments();
  panel.innerHTML = '<b>Your habits this game</b>' + ['w', 'b'].map(c => {
    const found = {};
    plies.forEach((p, i) => {
      if (p.color !== c || !SLIP.includes(p.grade)) return;
      for (const w of analyseMistake(i).why) (found[w.key] ??= {rule: w.rule, at: []}).at.push(i);
    });
    const top = Object.entries(found).sort((a, b) => b[1].at.length - a[1].at.length).slice(0, 3);
    return `<div class="deep"><h3>${c === 'w' ? 'White' : 'Black'}</h3>` + (top.map(([k, v]) =>
      `<p style="margin-top:8px"><b>${k}</b>, ${v.at.length} time${v.at.length > 1 ? 's' : ''}. ${v.rule}</p>` +
      v.at.map(i => `<button data-i="${i + 1}">${Math.floor(plies[i].n)}${c === 'w' ? '.' : '…'} ${plies[i].san}</button>`).join('')
    ).join('') || '<p>No clear mistakes. Nicely done.</p>') + '</div>';
  }).join('');
};
panel.onclick = e => {
  const b = e.target.closest('[data-i]');
  if (b) { stop(); go(+b.dataset.i); $id('coach').scrollIntoView({behavior: 'smooth', block: 'nearest'}); }
};
})();

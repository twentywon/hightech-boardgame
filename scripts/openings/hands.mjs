// Film four short stories with the live table, card art and articulated players.
import { shoot } from "./studio.mjs";

async function table(kind) {
  const T = await import("/@id/three");
  const { film, ramp, clamp, light, prepareDeck } = await import("/scripts/openings/rig.mjs");
  await prepareDeck();
  const [id, name] = {
    "indian-poker": ["indian", "IndianView"],
    "old-maid": ["oldmaid", "OldMaidView"],
    "one-card": ["onecard", "OneCardView"],
    hula: ["hula", "HulaView"],
  }[kind];
  const views = await import("/src/games/" + id + "/view.ts");
  const rules = await import("/src/games/" + id + "/rules.ts");
  const host = document.querySelector("main");
  const view = new views[name](host, "high");
  cancelAnimationFrame(view.clock);
  const v = (...a) => new T.Vector3(...a);
  const mix = (a, b, u) => a.map((x, i) => x + (b[i] - x) * u);
  const wave = p => Math.sin(Math.PI * p);
  const pi = Math.PI;
  let seed = 1327;
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  const cards = view.cards;
  function dealWhere(matches) {
    for (let i = 0; i < 1000; i++) {
      const state = rules.createGame(random);
      if (matches(state)) return state;
    }
    throw Error("No suitable opening deal for " + kind);
  }

  if (kind === "indian-poker") {
    // Crane up from the gold-backed card, following the robot's actual arm rig.
    const state = dealWhere(s => s.cards[1] === 10);
    view.place({ ...state, phase:"bet" });
    view.mine.visible = false;
    // The signs on the near rail hide the card from a low camera.
    view.scene.traverse(o => {
      if (o.material?.map && [view.sign.texture, view.count.texture].includes(o.material.map)) o.parent.visible = false;
    });
    const gleam = light(view.scene, 0xffc674, 5);
    film(view, (t, aim) => {
      const lift = clamp((t - .29) / 1.89), dolly = ramp(0, 2.94, t);
      view.pose(lift);
      view.figure.idle(t);
      const at = view.theirs.getWorldPosition(v());
      gleam.position.copy(at).add(v(1, 2, 1));
      gleam.intensity = .9 + 3 * wave(lift);
      const end = ramp(1.12, 2.67, t);
      aim(mix([-2.55,5.75,1.54], [1.3,5.9,5.55], dolly),
        [at.x*.85, at.y+.15-1.5*end, at.z-.12], 32+9*wave(dolly)+3*end);
    });
    return;
  }

  if (kind === "old-maid") {
    // A red fan of backs on the left. Its middle card escapes, flips,
    // and leaves the other animals staring at the thief.
    const state = dealWhere(({ hands }) =>
      hands[1].length >= 5 && hands[1].indexOf(52) === Math.floor(hands[1].length / 2));
    view.place(state);
    const card = cards[52], start = card.position.clone(), q = card.quaternion.clone();
    const endQ = new T.Quaternion().setFromEuler(new T.Euler(1.24, -.13, .08));
    const spot = light(view.scene, 0xffcc83, 4);
    film(view, (t, aim) => {
      const slide = ramp(.18,1.2,t), show = ramp(.87,2.32,t);
      const snap = wave(ramp(2.31,2.8,t)), turn = ramp(.87,2.2,t);
      const camera = ramp(0,2.93,t);
      card.position.copy(start).add(v(.15*slide,1.41*slide, .54*slide))
        .lerp(v(.58,3.68,4.52),show);
      card.position.y += .18*wave(show) + .08*snap;
      card.quaternion.copy(q).slerp(endQ,turn);
      card.rotateY(.25*wave(show) - .06*snap);
      spot.position.copy(card.position).add(v(.4,1,1.5));
      spot.intensity = 1.7*show;
      view.heads.forEach((head, i) => {
        head.rotation.z = (.16 + .05*i) * (i%2 ? -1 : 1) * ramp(1.14+i*.09,2.63,t);
        head.position.y = 4.92 + .19 * wave(ramp(1.54+i*.07,2.64,t));
      });
      aim(mix([-.1,5.15,7.45],[0,4.72,7.7],camera),
        mix([-1.4,1.93,-1],[0,3.58,3.9],camera), 55 - 13*camera);
    });
    return;
  }

  if (kind === "one-card") {
    // Four sixes in turn order around the bed. The discards change suits
    // while the last player launches a matching ace from the near hand.
    const hands = [[0,10,16,24,44,48],[13,19,18],[31,36,2],[5,23,39]];
    const discards = [50,44,18,31,5,0];
    const pile = Array.from({length:54},(_,i)=>i).filter(c=>c!==50 && !hands.flat().includes(c));
    const initial = { ...rules.createGame(random), hands, pile, discard:[50] };
    discards.slice(1).reduce((s, to) => {
      const state = rules.play(s,{from:-1,to,extra:-1},random);
      if (!state) throw Error("Invalid one-card throw");
      return state;
    }, initial);
    view.place(initial);
    const glint = light(view.scene, 0xffdd86, 3.8);
    film(view, (t, aim) => {
      const dolly = ramp(.04,2.93,t);
      discards.slice(1).forEach((id,i) => {
        const delay = [.06,.48,.87,1.25,1.66][i];
        const u = ramp(delay,delay+(i===4 ? .92 : .55),t);
        const pose = view.poses.get(id), card = cards[id];
        const arc = wave(u);
        card.position.set(...mix([pose.x,pose.y,pose.z],[.9+(i%2 ? -.07:.04),.061+.021*i,-.1],u));
        card.position.y += (i===4 ? 1.04 : .67)*arc;
        card.rotation.set(-arc*.21, (pose.turn || 0)*(1-u) + arc*(i%2 ? -.43:.49) + (i-3)*.16*u, (pose.up?0:pi)*(1-u));
        card.scale.setScalar((pose.s||1)*(1-u)+u);
      });
      glint.position.set(.4,1.5,.06);
      glint.intensity = 1.3*wave(ramp(1.98,2.9,t));
      aim(mix([-1.1,6.25,6.35],[1.5,2.28,1.07],dolly),
        mix([0,.05,-.54],[.71,.1,-.09],dolly), 55-13*dolly);
    });
    return;
  }

  // Hula: lift the seven, then lay a whole heart straight in one ripple.
  const run = [19,20,21,22,23,24,25];
  const state = rules.createGame(3, 3, random);
  const rest = [...state.stock,...state.discard,...state.hands.flat()].filter(c=>!run.includes(c));
  state.hands = [run,rest.splice(0,7),rest.splice(0,7),rest.splice(0,7)];
  state.discard = rest.splice(0,1);
  state.stock = rest;
  view.place(state);
  const glint = light(view.scene,0xffcb95,3.2);
  film(view, (t, aim) => {
    const pull = ramp(.06,2.94,t);
    run.forEach((id,i) => {
      const u = ramp(.07 + i*.227, 1.05 + i*.227,t);
      const arc = wave(u), x = (i-3);
      const card = cards[id];
      card.position.set(.78*x+.08*arc, .05 + .74*arc, 3.95 - u*1.84 + .021*x*x*u);
      card.rotation.set(.55*arc,-.06*x*u, .48*arc);
    });
    glint.position.set(-2.37+4.74*ramp(.45,2.38,t),1.1,2.28);
    glint.intensity = wave(ramp(.2,2.86,t));
    aim(mix([-3.95,1.8,5.85],[.65,4.53,4.7],pull),
      [-1.84*(1-pull),.06+.35*wave(pull),3.58-1.88*pull-.5*wave(pull)], 32+6*pull+5*wave(pull));
  });
}

for (const kind of ["indian-poker", "old-maid", "one-card", "hula"]) await shoot(kind,table);

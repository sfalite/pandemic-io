import { defineSim } from "@moddio/sim";

const MAP_W = 61;
const MAP_H = 57;
const TILE = 64;
const WORLD_W = MAP_W * TILE;
const WORLD_H = MAP_H * TILE;
const WALL_MASK = "111111111111111111111111111111111111111111111111111111111111110000000000000000000000000000000000000000000001000000000000011000000000000000000000000000000000000000000001100000000000001100000000000000000000000000000000000000000000101000000000000110000011111111110110001111101111000000000000010000111111000011000000000000001010000100000000100000000000001000010000100001100000000000000110001010000000010000000000000100001000010000110000000000000011101101000000001000000000000010000100001000011000000001000001010100100000000100000000000001000010000000001100000000100011100000010000000010000000000000100001000010000110000000011111000000001111100001000000000000010000111111000011000000000000000000000100010000100000000000001000000000000001100111111100001111100110001011010000000000000100000000000000110010000011111100010001000101001000000000000010000000000000011001000000000000001000100010100100000000000001000000000000001100100000000001000100010111010010000000000000100000000000000110010000010000111110001000001111000000000000110000000000000011001000011000010000000100000010000000000000001000000000000001100111111000001000000000000001000000000000000100000000000000110010000100000000000000000000100000000000000010000000000000011001000010000000000000100000010000000000000001000000000000001100100000000000000000010000001000000000000000100000000000000110011100110011110011111111000100000000000000010000000000000011001000010000010000001000100010000000000000011010000000000001100100001000001000000100011011000000000000000101000000000000110010000100000100000010000000000000000000000011000000000000011001000010000010000001000000000000000000000000110000000000001100111111000001000000100000000000000000000000010000000000000110000000000000111111110000000000000000000000001000000000000011000000000000000000000000000000000000000000000100000000000001100000000000000000000000000000000000000000001111000000000000110000000000000000000000000000000000000000000000000000000000011000000000000000000000000000000000000000000000000000000000001100000000000000000000000000000000000000000000000000000000000110000000000000000000000000000000000000000000000000000000000011000000000000000000000000000000000000000000011110000111011101100000000000000000000000000000000000000000000110000010000010110000000000000000000000000000000000000000000011000001000001011000000000000000000000000011111100000000000000100000101110101100000000001100111111100001000010000000000000010000010010010110000000000100001000011100110001000000000000001000001001001011000011101110000100000010001000100000000000000100000100100101100001000000000010000001000110110000000000000010000011111110110000100000000001000000100000010000000000000101000000000000011000010000010000111100111110001000000000000001000000000000001100001000001000000000000001000000000000000000100000000000000110000111111101111100111100100000000000000000010000000000000011000000010000100100001000010000000000000000001000000000000001100000000011000010000100000000000000000000000100000000000000110000000001000001000010000100001101110110001010000000000000011000000010100000100001000010001001000100100011110000000000001100000001010000010000100001000110000001010000001000000000000110000000111111111111111111100000010000001000010100000000000011000000000000000000000000000000000110000100001000000000000001100000000000000000000000000000000000111100000111000000000000110000000000000000000000000000000000000000000000100000000000011111111111111111111111111111111111111111111111111111111111111";
const CIVILIAN_COUNT = 125;
const TICK_RATE = 20;
const PLAYER_RADIUS = 15;
const CIVILIAN_RADIUS = 10;
const SYMPTOMS = ["cough", "vomit", "diarreia", "sneeze"] as const;
type Symptom = typeof SYMPTOMS[number];
type Person = {
  id: string; x: number; y: number; vx: number; vy: number;
  infected: boolean; human: boolean; incubation: number; symptomatic: boolean;
  symptom: Symptom; symptomCooldown: number; recovery: number; immunity: number;
  immunityDecay: number; health: number; damageCooldown: number;
};
type Player = Person & {
  name: string; move: [number, number]; mask: boolean; pills: number;
  vaccines: number; researchKits: number; cleaners: number; scanTicks: number;
  deaths: number; respawnTicks: number;
  actions: { scan: boolean; pill: boolean; vaccine: boolean; research: boolean; mask: boolean; cleaner: boolean };
};
type Cloud = { id: number; x: number; y: number; kind: Symptom; life: number; radius: number };
type State = {
  players: Record<string, Player>; civilians: Record<string, Person>; clouds: Cloud[];
  phase: 0 | 1 | 2; timeLeft: number; infectedCount: number; healthyCount: number;
  infectionRatio: number; infectivity: number; lethality: number; difficulty: string;
  difficultyMultiplier: number; mutationInterval: number; mutationTimer: number;
  mutationLevel: number; deaths: number; cureProgress: number; currentInfectionState: string;
  virusType: string; nextCloudId: number; lastMessage: string; messageTicks: number;
  winner: string; frame: number;
};
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
function wallAt(x: number, y: number): boolean {
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return true;
  return WALL_MASK[ty * MAP_W + tx] === "1";
}
function openPosition(ctx: any): { x: number; y: number } {
  for (let tries = 0; tries < 120; tries++) {
    const tx = 1 + ctx.int(MAP_W - 2), ty = 1 + ctx.int(MAP_H - 2);
    if (WALL_MASK[ty * MAP_W + tx] === "0") return { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
  }
  return { x: WORLD_W / 2, y: WORLD_H / 2 };
}
function makePerson(id: string, x: number, y: number, human: boolean): Person {
  return { id, x, y, vx: 0, vy: 0, infected: false, human, incubation: 0,
    symptomatic: false, symptom: "cough", symptomCooldown: 80, recovery: 0,
    immunity: 0, immunityDecay: 0, health: 100, damageCooldown: 0 };
}
function say(s: State, message: string) { s.lastMessage = message; s.messageTicks = 80; }
function infect(s: State, person: Person, ctx: any): boolean {
  if (!person || person.infected || person.immunity > 0) return false;
  person.infected = true; person.incubation = 20 * (8 + ctx.int(18));
  person.symptomatic = false; person.symptom = SYMPTOMS[ctx.int(SYMPTOMS.length)];
  person.symptomCooldown = 20 * (3 + ctx.int(5)); person.recovery = 20 * (75 + ctx.int(100));
  return true;
}
function cure(s: State, p: Person) {
  if (!p.infected) return false;
  p.infected = false; p.symptomatic = false; p.incubation = 0; p.recovery = 0;
  p.immunity = 0.25; p.immunityDecay = 5; p.symptomCooldown = 100;
  return true;
}
function dist2(a: {x:number;y:number}, b: {x:number;y:number}) { const dx=a.x-b.x,dy=a.y-b.y; return dx*dx+dy*dy; }
function movePerson(p: Person, dx: number, dy: number, speed: number) {
  const len = Math.sqrt(dx*dx+dy*dy) || 1; dx = dx/len*speed; dy = dy/len*speed;
  const nx = clamp(p.x + dx, PLAYER_RADIUS, WORLD_W - PLAYER_RADIUS);
  if (!wallAt(nx, p.y) && !wallAt(nx + (dx > 0 ? PLAYER_RADIUS : -PLAYER_RADIUS), p.y)) p.x = nx;
  const ny = clamp(p.y + dy, PLAYER_RADIUS, WORLD_H - PLAYER_RADIUS);
  if (!wallAt(p.x, ny) && !wallAt(p.x, ny + (dy > 0 ? PLAYER_RADIUS : -PLAYER_RADIUS))) p.y = ny;
}
function updateCounts(s: State) {
  let infected = 0, healthy = 0;
  for (const id of Object.keys(s.civilians).sort()) { if (s.civilians[id].infected) infected++; else healthy++; }
  for (const id of Object.keys(s.players).sort()) { if (s.players[id].health > 0) { if (s.players[id].infected) infected++; else healthy++; } }
  s.infectedCount = infected; s.healthyCount = healthy;
}
function endGame(s: State, winner: string) { if (s.phase === 2) return; s.phase = 2; s.winner = winner; say(s, winner); }
function spawnCloud(s: State, x: number, y: number, kind: Symptom) {
  if (s.clouds.length >= 80) s.clouds.shift();
  s.clouds.push({ id: s.nextCloudId++, x, y, kind, life: 30, radius: kind === "sneeze" ? 100 : kind === "cough" ? 82 : 68 });
}
function nearestCivilian(s: State, p: Person, maxDistance: number, infectedOnly = false): Person | null {
  let best: Person | null = null, bestD = maxDistance * maxDistance;
  for (const id of Object.keys(s.civilians).sort()) {
    const c = s.civilians[id]; if (infectedOnly && !c.infected) continue;
    const d = dist2(p,c); if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}
function useActions(s: State, p: Player, ctx: any) {
  const a = p.actions;
  if (a.mask) { p.mask = !p.mask; say(s, p.mask ? "Mask equipped: infection risk reduced." : "Mask removed."); }
  if (a.scan) { p.scanTicks = 20 * 5; say(s, "Scanner: infected civilians are highlighted in red for 5 seconds."); }
  if (a.pill) {
    if (p.pills <= 0) say(s, "No pills left.");
    else { p.pills--; p.health = Math.min(100, p.health + 20);
      if (p.infected && p.infected && ctx.rng() < 0.70 && s.virusType === "virus") { cure(s,p); say(s,"Pill worked: you were cured!"); }
      else say(s,"Pill used: +20 health."); }
  }
  if (a.vaccine) {
    if (p.vaccines <= 0) say(s,"No vaccine doses left.");
    else { p.vaccines--; p.health = Math.min(100,p.health+30); const target = p.infected ? p : nearestCivilian(s,p,145,true);
      if (target && target.infected && ctx.rng() < 0.90) { cure(s,target); say(s,target.id===p.id?"Vaccine cured you!":"Nearby infected civilian cured!"); }
      else say(s,"Vaccine used: +30 health."); }
  }
  if (a.research) {
    if (p.researchKits <= 0) say(s,"No research kits left.");
    else { p.researchKits--; s.cureProgress = Math.min(100,s.cureProgress+8);
      if (ctx.rng() < 0.20 && s.infectedCount > 0) { let cured=0; const attempts=1+ctx.int(2);
        for(let i=0;i<attempts;i++){ const target=nearestCivilian(s,p,100000,true); if(target && cure(s,target)){cured++;target.immunity=0.25;target.immunityDecay=5;} }
        say(s,`Research complete: cure progress +8%${cured?`, ${cured} infected cured`:""}.`);
      } else say(s,"Research advanced: cure progress +8%."); }
  }
  if (a.cleaner) {
    if (p.cleaners <= 0) say(s,"No cleaner charges left.");
    else { p.cleaners--; const before=s.clouds.length; s.clouds=s.clouds.filter(c=>dist2(c,p)>180*180); say(s,`Area cleaned (${before-s.clouds.length} symptom clouds removed).`); }
  }
  p.actions = { scan:false,pill:false,vaccine:false,research:false,mask:false,cleaner:false };
}

export default defineSim({
  name: "pandemic-io",
  version: "1",
  tickRate: TICK_RATE,
  maxPlayers: 16,
  input: { move: ["i8", "i8"], buttons: { flags: ["scan", "pill", "vaccine", "research", "mask", "cleaner"] } },
  init(ctx) {
    const civilians: Record<string,Person> = {};
    for (let i=0;i<CIVILIAN_COUNT;i++) { const pos=openPosition(ctx); civilians[`c${String(i).padStart(3,"0")}`]=makePerson(`c${String(i).padStart(3,"0")}`,pos.x,pos.y,true); }
    return { players:{}, civilians, clouds:[], phase:0, timeLeft:15, infectedCount:0, healthyCount:CIVILIAN_COUNT,
      infectionRatio:0.04, infectivity:0.045, lethality:0.055, difficulty:"normal", difficultyMultiplier:1,
      mutationInterval:180, mutationTimer:180, mutationLevel:0, deaths:0, cureProgress:0,
      currentInfectionState:"normal", virusType:ctx.int(2)===0?"virus":"parasite", nextCloudId:1,
      lastMessage:"Prevent the virus from spreading.", messageTicks:120, winner:"", frame:0 } as State;
  },
  join(s, id, ctx, info) {
    const pos=openPosition(ctx); const p=makePerson(id,pos.x,pos.y,true) as Player;
    p.name=info.name||"Player"; p.move=[0,0]; p.mask=false; p.pills=2; p.vaccines=1; p.researchKits=2; p.cleaners=2;
    p.scanTicks=0; p.deaths=0; p.respawnTicks=0;
    p.actions={scan:false,pill:false,vaccine:false,research:false,mask:false,cleaner:false}; s.players[id]=p;
  },
  leave(s,id) { delete s.players[id]; },
  onInput(s,id,input) {
    const p=s.players[id]; if(!p)return;
    p.move=[clamp(input.move[0]/127,-1,1),clamp(input.move[1]/127,-1,1)];
    for(const key of ["scan","pill","vaccine","research","mask","cleaner"] as const) if(input.buttons[key]) p.actions[key]=true;
  },
  step(s,ctx) {
    s.frame=ctx.frame;
    for(const id of Object.keys(s.players).sort()) {
      const p=s.players[id];
      if(p.respawnTicks>0){p.respawnTicks--; if(p.respawnTicks===0){const pos=openPosition(ctx);p.x=pos.x;p.y=pos.y;p.health=100;p.infected=false;p.immunity=0;p.infected=false;say(s,`${p.name} respawned.`);} continue;}
      movePerson(p,p.move[0],p.move[1],3.4);
      if(p.scanTicks>0)p.scanTicks--;
      if(s.phase===1) useActions(s,p,ctx); else p.actions={scan:false,pill:false,vaccine:false,research:false,mask:false,cleaner:false};
    }
    // Civilian wandering and symptom/recovery timers run only on deterministic ticks.
    for(const id of Object.keys(s.civilians).sort()) {
      const c=s.civilians[id];
      if(ctx.frame%20===0 && ctx.int(100)<35){const angle=ctx.int(4); const dirs=[[1,0],[-1,0],[0,1],[0,-1]];c.vx=dirs[angle][0];c.vy=dirs[angle][1];}
      movePerson(c,c.vx,c.vy,2.2);
    }
    if(s.phase===1) {
      for(const id of Object.keys(s.civilians).sort()) {
        const c=s.civilians[id];
        if(c.immunity>0){c.immunity=Math.max(0,c.immunity-1/20/Math.max(1,c.immunityDecay*20));}
        if(c.infected){if(c.incubation>0){c.incubation--; if(c.incubation===0){c.symptomatic=true;say(s,`${c.symptom} reported — infection spreading.`);}}
          if(c.recovery>0){c.recovery--; if(c.recovery===0 && ctx.rng()<0.25){cure(s,c);}}
          if(c.symptomatic){c.symptomCooldown--; if(c.symptomCooldown<=0){spawnCloud(s,c.x,c.y,c.symptom);c.symptomCooldown=20*(3+ctx.int(5));}}
        }
      }
      for(const id of Object.keys(s.players).sort()) {
        const p=s.players[id]; if(p.respawnTicks>0)continue;
        if(p.immunity>0)p.immunity=Math.max(0,p.immunity-1/20/Math.max(1,p.immunityDecay*20));
        if(p.infected){if(p.incubation>0){p.incubation--;if(p.incubation===0){p.symptomatic=true;say(s,`${p.name} is now symptomatic.`);}}
          if(p.recovery>0){p.recovery--;if(p.recovery===0&&ctx.rng()<0.25)cure(s,p);}
          if(p.symptomatic){p.symptomCooldown--;if(p.symptomCooldown<=0){spawnCloud(s,p.x,p.y,p.symptom);p.symptomCooldown=20*(3+ctx.int(5));}}
          if(p.damageCooldown>0)p.damageCooldown--; if(p.symptomatic&&p.damageCooldown===0&&ctx.rng()<s.lethality*0.015){p.health-=10;p.damageCooldown=40;}
          if(p.health<=0){p.deaths++;s.deaths++;p.respawnTicks=20*5;p.health=0;p.infected=false;say(s,`${p.name} was hospitalized and will respawn.`);}
        }
      }
      // Clouds are the converted equivalents of the legacy cough/vomit/diarrhea/sneeze projectiles.
      for(const cloud of s.clouds){cloud.life--;for(const id of Object.keys(s.civilians).sort()){const c=s.civilians[id];if(!c.infected&&dist2(c,cloud)<cloud.radius*cloud.radius){const base=cloud.kind==="sneeze"?0.012:cloud.kind==="cough"?0.009:0.006;if(ctx.rng()<base*s.infectivity/0.045)infect(s,c,ctx);}}
        for(const id of Object.keys(s.players).sort()){const p=s.players[id];if(p.health>0&&!p.infected&&dist2(p,cloud)<cloud.radius*cloud.radius){let chance=(cloud.kind==="sneeze"?0.012:0.008)*s.infectivity/0.045;if(p.mask)chance*=0.2;if(ctx.rng()<chance)infect(s,p,ctx);}}
      }
      s.clouds=s.clouds.filter(c=>c.life>0);
      // Short-range person-to-person transmission.
      if(ctx.frame%10===0){const infected: Person[]=[]; for(const cid of Object.keys(s.civilians).sort()){const candidate=s.civilians[cid];if(candidate.infected&&candidate.symptomatic)infected.push(candidate);} for(const pid of Object.keys(s.players).sort()){const candidate=s.players[pid];if(candidate.infected&&candidate.symptomatic)infected.push(candidate);}
        for(const source of infected){for(const id of Object.keys(s.civilians).sort()){const target=s.civilians[id];if(!target.infected&&dist2(source,target)<64*64&&ctx.rng()<s.infectivity*0.5)infect(s,target,ctx);}
          for(const id of Object.keys(s.players).sort()){const target=s.players[id];if(target.health>0&&!target.infected&&dist2(source,target)<64*64){let chance=s.infectivity*0.018;if(target.mask)chance*=0.2;if(ctx.rng()<chance)infect(s,target,ctx);}}
        }
      }
      if(ctx.frame%TICK_RATE===0){s.timeLeft=Math.max(0,s.timeLeft-1);s.mutationTimer--;
        if(s.mutationTimer<=0){s.mutationLevel++;s.infectivity=Math.min(0.5,s.infectivity+0.014);s.lethality=Math.min(0.5,s.lethality+0.006);s.cureProgress=Math.max(0,s.cureProgress-(1+ctx.int(3))*s.difficultyMultiplier);s.mutationTimer=Math.max(30,Math.floor(s.mutationInterval-s.infectedCount/10));say(s,`Mutation ${s.mutationLevel}: infectivity and lethality increased.`);}
        if(s.timeLeft===0)endGame(s,s.cureProgress>=100?"Humans win — the cure is complete!":"Outbreak continues — time is up.");
      }
    } else if(s.phase===0 && ctx.frame%TICK_RATE===0){s.timeLeft=Math.max(0,s.timeLeft-1);if(s.timeLeft===0){const ids=Object.keys(s.civilians).sort();if(ids.length){const victim=s.civilians[ids[ctx.int(ids.length)]];infect(s,victim,ctx);}s.phase=1;s.timeLeft=300;say(s,`Outbreak started (${s.virusType}). Find infected people and develop the cure!`);}}
    if(s.messageTicks>0)s.messageTicks--;
    updateCounts(s);
    if(s.phase===1){if(s.cureProgress>=100)endGame(s,"Humans win — the cure is complete!");else if(s.healthyCount===0)endGame(s,"Outbreak wins — everyone is infected.");else if(s.infectedCount===0&&s.mutationLevel>0)endGame(s,"Humans win — the outbreak has ended.");}
  }
});

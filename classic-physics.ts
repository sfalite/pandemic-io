import { CLASSIC_DEBRIS_DATA } from "./classic-debris-data.js";
import { getClassicEntityDimensions } from "./engine/modu-actor-runtime.js";

export interface ClassicDebrisBody {
  id: string;
  gid: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  rotation: number;
  angularVelocity: number;
  density: number;
  friction: number;
  restitution: number;
  linearDamping: number;
  angularDamping: number;
}

export interface ClassicVec2 {
  x: number;
  y: number;
}

const MAX_LINEAR_SPEED = 12;
const MAX_ANGULAR_SPEED = 7;
const PENETRATION_SLOP = 0.35;
const PI_OVER_180 = Math.PI / 180;

export function createClassicDebris(): ClassicDebrisBody[] {
  return CLASSIC_DEBRIS_DATA.map((seed) => ({
    id: `debris-${seed.id}`,
    gid: seed.gid,
    // The original client draws tile objects at (x, y - height), so the
    // corresponding body centre is (x + width/2, y - height/2).
    x: seed.x + seed.width / 2,
    y: seed.y - seed.height / 2,
    vx: 0,
    vy: 0,
    width: seed.width,
    height: seed.height,
    rotation: seed.rotation,
    angularVelocity: 0,
    density: 1,
    friction: 0.01,
    restitution: 0.01,
    linearDamping: 5,
    angularDamping: 8,
  }));
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function compareBodyIds(a: ClassicDebrisBody, b: ClassicDebrisBody): number {
  // Use code-unit ordering: localeCompare is not available in modd.io's sim realm.
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

function bodyAxes(body: ClassicDebrisBody): { cos: number; sin: number } {
  const angle = body.rotation * PI_OVER_180;
  return { cos: Math.cos(angle), sin: Math.sin(angle) };
}

function wallOverlap(
  x: number,
  y: number,
  width: number,
  height: number,
  wallRows: readonly string[],
  tileSize: number,
  mapCols: number,
  mapRows: number,
  rotationDegrees = 0,
): boolean {
  const angle = rotationDegrees * PI_OVER_180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const halfWidth = cos * width / 2 + sin * height / 2;
  const halfHeight = sin * width / 2 + cos * height / 2;
  const minX = Math.floor((x - halfWidth + 0.01) / tileSize);
  const maxX = Math.floor((x + halfWidth - 0.01) / tileSize);
  const minY = Math.floor((y - halfHeight + 0.01) / tileSize);
  const maxY = Math.floor((y + halfHeight - 0.01) / tileSize);
  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      if (tx < 0 || ty < 0 || tx >= mapCols || ty >= mapRows) return true;
      if (wallRows[ty]?.charAt(tx) === "1") return true;
    }
  }
  return false;
}

function projectedRadius(body: ClassicDebrisBody, axisX: number, axisY: number): number {
  const axes = bodyAxes(body);
  return Math.abs(axisX * axes.cos + axisY * axes.sin) * body.width / 2 +
    Math.abs(-axisX * axes.sin + axisY * axes.cos) * body.height / 2;
}

/** Deterministic Separating Axis Theorem (SAT) contacts with mass-weighted correction and friction. */
function collideDebrisPairs(bodies: ClassicDebrisBody[]): void {
  const ordered = [...bodies].sort(compareBodyIds);
  for (let i = 0; i < ordered.length; i++) {
    const a = ordered[i];
    for (let j = i + 1; j < ordered.length; j++) {
      const b = ordered[j];
      const aAxes = bodyAxes(a);
      const bAxes = bodyAxes(b);
      const axes = [
        { x: aAxes.cos, y: aAxes.sin },
        { x: -aAxes.sin, y: aAxes.cos },
        { x: bAxes.cos, y: bAxes.sin },
        { x: -bAxes.sin, y: bAxes.cos },
      ];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      let smallestOverlap = Infinity;
      let normalX = 0;
      let normalY = 0;
      let separated = false;
      for (const axis of axes) {
        const centerDistance = dx * axis.x + dy * axis.y;
        const overlap = projectedRadius(a, axis.x, axis.y) + projectedRadius(b, axis.x, axis.y) - Math.abs(centerDistance);
        if (overlap <= 0) { separated = true; break; }
        if (overlap < smallestOverlap) {
          smallestOverlap = overlap;
          const sign = centerDistance < 0 ? -1 : 1;
          normalX = axis.x * sign;
          normalY = axis.y * sign;
        }
      }
      if (separated || smallestOverlap <= 0) continue;

      const inverseMassA = 1 / Math.max(0.25, a.density);
      const inverseMassB = 1 / Math.max(0.25, b.density);
      const inverseMassTotal = inverseMassA + inverseMassB;
      const correction = Math.max(0, smallestOverlap - PENETRATION_SLOP) * 0.72 / inverseMassTotal;
      a.x -= normalX * correction * inverseMassA;
      a.y -= normalY * correction * inverseMassA;
      b.x += normalX * correction * inverseMassB;
      b.y += normalY * correction * inverseMassB;

      const contactX = (a.x + b.x) * 0.5;
      const contactY = (a.y + b.y) * 0.5;
      const armAX = contactX - a.x;
      const armAY = contactY - a.y;
      const armBX = contactX - b.x;
      const armBY = contactY - b.y;
      const omegaA = a.angularVelocity * PI_OVER_180;
      const omegaB = b.angularVelocity * PI_OVER_180;
      const velocityAX = a.vx - omegaA * armAY;
      const velocityAY = a.vy + omegaA * armAX;
      const velocityBX = b.vx - omegaB * armBY;
      const velocityBY = b.vy + omegaB * armBX;
      const relativeX = velocityBX - velocityAX;
      const relativeY = velocityBY - velocityAY;
      const normalSpeed = relativeX * normalX + relativeY * normalY;
      if (normalSpeed >= 0) continue;

      const restitution = clamp(Math.min(a.restitution, b.restitution), 0, 0.35);
      const normalImpulse = -(1 + restitution) * normalSpeed / inverseMassTotal;
      let impulseX = normalImpulse * normalX;
      let impulseY = normalImpulse * normalY;
      a.vx -= impulseX * inverseMassA;
      a.vy -= impulseY * inverseMassA;
      b.vx += impulseX * inverseMassB;
      b.vy += impulseY * inverseMassB;

      const tangentRawX = relativeX - normalSpeed * normalX;
      const tangentRawY = relativeY - normalSpeed * normalY;
      const tangentLength = Math.hypot(tangentRawX, tangentRawY);
      if (tangentLength > 0.0001) {
        const tangentX = tangentRawX / tangentLength;
        const tangentY = tangentRawY / tangentLength;
        const frictionCoefficient = Math.sqrt(Math.max(0, a.friction) * Math.max(0, b.friction));
        const tangentImpulse = clamp(-(relativeX * tangentX + relativeY * tangentY) / inverseMassTotal, -normalImpulse * frictionCoefficient, normalImpulse * frictionCoefficient);
        impulseX = normalImpulse * normalX + tangentImpulse * tangentX;
        impulseY = normalImpulse * normalY + tangentImpulse * tangentY;
        a.vx -= tangentImpulse * tangentX * inverseMassA;
        a.vy -= tangentImpulse * tangentY * inverseMassA;
        b.vx += tangentImpulse * tangentX * inverseMassB;
        b.vy += tangentImpulse * tangentY * inverseMassB;
      }

      const inertiaA = Math.max(1, Math.max(0.25, a.density) * (a.width * a.width + a.height * a.height) / 12);
      const inertiaB = Math.max(1, Math.max(0.25, b.density) * (b.width * b.width + b.height * b.height) / 12);
      a.angularVelocity -= (armAX * impulseY - armAY * impulseX) / inertiaA / PI_OVER_180;
      b.angularVelocity += (armBX * impulseY - armBY * impulseX) / inertiaB / PI_OVER_180;
      a.angularVelocity = clamp(a.angularVelocity, -MAX_ANGULAR_SPEED, MAX_ANGULAR_SPEED);
      b.angularVelocity = clamp(b.angularVelocity, -MAX_ANGULAR_SPEED, MAX_ANGULAR_SPEED);
      a.vx = clamp(a.vx, -MAX_LINEAR_SPEED, MAX_LINEAR_SPEED);
      a.vy = clamp(a.vy, -MAX_LINEAR_SPEED, MAX_LINEAR_SPEED);
      b.vx = clamp(b.vx, -MAX_LINEAR_SPEED, MAX_LINEAR_SPEED);
      b.vy = clamp(b.vy, -MAX_LINEAR_SPEED, MAX_LINEAR_SPEED);
    }
  }
}

/**
 * Deterministic lightweight 2D body solver for the original 44 Tiled debris.
 * The modd.io simulation remains authoritative. This does not start a second
 * physics/network runtime; it reproduces the useful body behaviour in fixed ticks.
 */
export function stepClassicDebris(
  bodies: ClassicDebrisBody[],
  wallRows: readonly string[],
  tileSize: number,
  mapCols: number,
  mapRows: number,
): void {
  for (const body of [...bodies].sort(compareBodyIds)) {
    const linearDamping = 1 / (1 + Math.max(0, body.linearDamping) / 400);
    const angularDamping = 1 / (1 + Math.max(0, body.angularDamping) / 400);
    body.vx *= linearDamping;
    body.vy *= linearDamping;
    body.angularVelocity *= angularDamping;
    if (Math.abs(body.vx) < 0.015) body.vx = 0;
    if (Math.abs(body.vy) < 0.015) body.vy = 0;
    if (Math.abs(body.angularVelocity) < 0.02) body.angularVelocity = 0;

    body.vx = clamp(body.vx, -MAX_LINEAR_SPEED, MAX_LINEAR_SPEED);
    body.vy = clamp(body.vy, -MAX_LINEAR_SPEED, MAX_LINEAR_SPEED);
    body.angularVelocity = clamp(body.angularVelocity, -MAX_ANGULAR_SPEED, MAX_ANGULAR_SPEED);

    const nextX = body.x + body.vx;
    if (wallOverlap(nextX, body.y, body.width, body.height, wallRows, tileSize, mapCols, mapRows, body.rotation)) {
      body.vx = -body.vx * clamp(Math.max(body.restitution, 0.08), 0, 0.8);
    } else {
      body.x = nextX;
    }

    const nextY = body.y + body.vy;
    if (wallOverlap(body.x, nextY, body.width, body.height, wallRows, tileSize, mapCols, mapRows, body.rotation)) {
      body.vy = -body.vy * clamp(Math.max(body.restitution, 0.08), 0, 0.8);
    } else {
      body.y = nextY;
    }

    body.rotation += body.angularVelocity;
    if (body.rotation > 360 || body.rotation < -360) body.rotation %= 360;
  }

  collideDebrisPairs(bodies);

  // A final wall guard prevents a prop-prop separation from pushing a body into a tile.
  for (const body of [...bodies].sort(compareBodyIds)) {
    if (wallOverlap(body.x, body.y, body.width, body.height, wallRows, tileSize, mapCols, mapRows, body.rotation)) {
      body.vx = 0;
      body.vy = 0;
    }
  }
}

/** Resolve a player/civilian circle against debris and impart a push on contact. */
export function resolveCircleAgainstDebris(
  previousX: number,
  previousY: number,
  nextX: number,
  nextY: number,
  radius: number,
  bodies: ClassicDebrisBody[],
): ClassicVec2 {
  let x = nextX;
  let y = nextY;
  const moveX = nextX - previousX;
  const moveY = nextY - previousY;

  for (const body of [...bodies].sort(compareBodyIds)) {
    const { cos, sin } = bodyAxes(body);
    const dx = x - body.x;
    const dy = y - body.y;
    const localX = dx * cos + dy * sin;
    const localY = -dx * sin + dy * cos;
    const halfW = body.width / 2;
    const halfH = body.height / 2;
    let closestX = clamp(localX, -halfW, halfW);
    let closestY = clamp(localY, -halfH, halfH);
    let nxLocal = localX - closestX;
    let nyLocal = localY - closestY;
    let distance = Math.hypot(nxLocal, nyLocal);

    if (distance >= radius) continue;
    if (distance < 0.0001) {
      const penX = halfW - Math.abs(localX);
      const penY = halfH - Math.abs(localY);
      if (penX < penY) {
        nxLocal = localX >= 0 ? 1 : -1;
        nyLocal = 0;
        closestX = nxLocal * halfW;
        closestY = localY;
      } else {
        nxLocal = 0;
        nyLocal = localY >= 0 ? 1 : -1;
        closestX = localX;
        closestY = nyLocal * halfH;
      }
      distance = 0;
    } else {
      nxLocal /= distance;
      nyLocal /= distance;
    }

    const nx = nxLocal * cos - nyLocal * sin;
    const ny = nxLocal * sin + nyLocal * cos;
    const contactX = body.x + closestX * cos - closestY * sin;
    const contactY = body.y + closestX * sin + closestY * cos;
    x = contactX + nx * (radius + PENETRATION_SLOP);
    y = contactY + ny * (radius + PENETRATION_SLOP);

    const towardDot = moveX * nx + moveY * ny;
    if (towardDot < 0) {
      // The body receives the actor's movement component toward the obstacle.
      const impulseX = nx * towardDot * 0.72;
      const impulseY = ny * towardDot * 0.72;
      body.vx += impulseX / Math.max(0.5, body.density);
      body.vy += impulseY / Math.max(0.5, body.density);
      const rx = contactX - body.x;
      const ry = contactY - body.y;
      body.angularVelocity += clamp((rx * impulseY - ry * impulseX) * 0.025, -2, 2);
      body.vx = clamp(body.vx, -MAX_LINEAR_SPEED, MAX_LINEAR_SPEED);
      body.vy = clamp(body.vy, -MAX_LINEAR_SPEED, MAX_LINEAR_SPEED);
    }
  }
  return { x, y };
}

/**
 * Deterministic OBB-vs-circle collision between a mouse-aimed player and living civilians.
 * Player orientation uses the same 0..65535 aim angle that the renderer rotates to.
 * The optional wall test prevents contact separation from moving actors through map walls.
 */
export function resolvePlayerCivilianCollisions(
  players: Record<string, { id: string; x: number; y: number; aim: number }>,
  civilians: Record<string, { id: string; x: number; y: number; dead: boolean }>,
  isBlocked: (x: number, y: number, radius: number) => boolean,
): void {
  const playerIds = Object.keys(players).sort();
  const civilianIds = Object.keys(civilians).sort();
  // Use the legacy physics-body fixture dimensions (not the rendered sprite bounds).
  const playerBody = getClassicEntityDimensions("unitTypes", "homie");
  const civilianBody = getClassicEntityDimensions("unitTypes", "e4lOxYfOVw");
  const halfWidth = playerBody.hitboxWidth / 2;
  const halfHeight = playerBody.hitboxHeight / 2;
  const civilianRadius = Math.min(civilianBody.hitboxWidth, civilianBody.hitboxHeight) / 2;
  for (let pass = 0; pass < 2; pass++) {
    for (const playerId of playerIds) {
      const player = players[playerId];
      const angle = (player.aim / 65535) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      for (const civilianId of civilianIds) {
        const civilian = civilians[civilianId];
        if (civilian.dead) continue;
        let dx = civilian.x - player.x;
        let dy = civilian.y - player.y;
        if (dx * dx + dy * dy > 90 * 90) continue;
        const localX = dx * cos + dy * sin;
        const localY = -dx * sin + dy * cos;
        const closestX = Math.max(-halfWidth, Math.min(halfWidth, localX));
        const closestY = Math.max(-halfHeight, Math.min(halfHeight, localY));
        let normalX = localX - closestX;
        let normalY = localY - closestY;
        let distance = Math.hypot(normalX, normalY);
        let penetration = 0;
        if (distance < 0.0001) {
          const penX = halfWidth - Math.abs(localX);
          const penY = halfHeight - Math.abs(localY);
          if (penX <= penY) { normalX = localX >= 0 ? 1 : -1; normalY = 0; penetration = civilianRadius + penX; }
          else { normalX = 0; normalY = localY >= 0 ? 1 : -1; penetration = civilianRadius + penY; }
        } else {
          if (distance >= civilianRadius) continue;
          normalX /= distance; normalY /= distance; penetration = civilianRadius - distance;
        }
        const nx = normalX * cos - normalY * sin;
        const ny = normalX * sin + normalY * cos;
        penetration += 0.25;
        const civilianShare = penetration * 0.62;
        const playerShare = penetration - civilianShare;
        const nextCX = civilian.x + nx * civilianShare;
        const nextCY = civilian.y + ny * civilianShare;
        const nextPX = player.x - nx * playerShare;
        const nextPY = player.y - ny * playerShare;
        const civilianCanMove = !isBlocked(nextCX, nextCY, 20);
        const playerCanMove = !isBlocked(nextPX, nextPY, 20);
        if (civilianCanMove) { civilian.x = nextCX; civilian.y = nextCY; }
        if (playerCanMove) { player.x = nextPX; player.y = nextPY; }
        if (!civilianCanMove && !playerCanMove) {
          const safeCivilianX = civilian.x + nx * Math.max(0, penetration - playerShare);
          const safeCivilianY = civilian.y + ny * Math.max(0, penetration - playerShare);
          if (!isBlocked(safeCivilianX, safeCivilianY, 20)) { civilian.x = safeCivilianX; civilian.y = safeCivilianY; }
        }
      }
    }
  }
}

export const CLASSIC_ENTITY_DATA = {
  map: { width: 61, height: 57, tileWidth: 64, tileHeight: 64 },
  entities: {
    player: {
      entityType: "unit",
      dimensions: { width: 54, height: 50 },
      collisionSize: { width: 40, height: 40 },
      physics: { dynamic: true, density: 1, friction: 0, restitution: 0, linearDamping: 6, angularDamping: 1, fixedRotation: false, spriteScale: 1 },
    },
    civilian: {
      entityType: "unit",
      dimensions: { width: 54, height: 50 },
      collisionSize: { width: 40, height: 40 },
      physics: { dynamic: true, density: 1, friction: 0, restitution: 0, linearDamping: 8, angularDamping: 1, fixedRotation: false, spriteScale: 1 },
    },
    ghost: {
      entityType: "unit",
      dimensions: { width: 54, height: 50 },
      collisionSize: { width: 40, height: 40 },
      physics: { dynamic: true, density: 1, friction: 0, restitution: 0, linearDamping: 8, angularDamping: 1, fixedRotation: false, spriteScale: 1 },
    },
    wall: {
      entityType: "unit",
      dimensions: { width: 144, height: 24 },
      collisionSize: { width: 144, height: 24 },
      physics: { kinematic: true },
    },
    bouncyWall: {
      entityType: "unit",
      dimensions: { width: 144, height: 24 },
      collisionSize: { width: 144, height: 24 },
      physics: { kinematic: true, restitution: 2 },
    },
    bed: {
      entityType: "unit",
      dimensions: { width: 128, height: 184 },
      collisionSize: { width: 128, height: 184 },
      physics: { dynamic: true, density: 1, friction: 0.01, restitution: 0.01, linearDamping: 5, angularDamping: 8, fixedRotation: false, spriteScale: 1 },
    },
    smallBox: {
      entityType: "unit",
      dimensions: { width: 58, height: 58 },
      collisionSize: { width: 58, height: 58 },
      physics: { dynamic: true, density: 1, friction: 0.01, restitution: 0.01, linearDamping: 5, angularDamping: 8, fixedRotation: false, spriteScale: 1 },
    },
    greenBed: {
      entityType: "unit",
      dimensions: { width: 128, height: 184 },
      collisionSize: { width: 128, height: 184 },
      physics: { dynamic: true, density: 1, friction: 0.01, restitution: 0.01, linearDamping: 5, angularDamping: 8, fixedRotation: false, spriteScale: 1 },
    },
  },
};

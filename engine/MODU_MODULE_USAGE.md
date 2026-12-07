# Uso modular da Modu Engine no Pandemic.io (R2)

## O que esta atualização realmente liga

- A simulação ainda é `sim.ts`, e continua sendo a única autoridade do jogo e da rede.
- `modu-live-world.ts` liga `GameMigrator`, `EntityTypeRegistry`, `GameMode`, `Clock`, `ScriptAPI`, `EventEmitter`, modelos `Unit/Player/Item/Projectile/Prop/Region/Sensor`, `Inventory`, `AbilityManager`, `CombatSystem`, `Map2d`, `Rect`, `Polygon`, `Matrix2d`, `Vec2`, `Vec3` e `CoordinateUtils` ao estado atual.
- `modu-live-protocol.ts` usa `InputBuffer`, `WorldSnapshot`, `DeltaCompressor`, `InterestManagement`, `MessageType`, `encodeTransform/decodeTransform`, `buildEntityCreatePayload/mergeStatsUpdate` e `CollisionFilter` para preparar e inspecionar snapshots do estado autoritativo. Não abre uma segunda conexão de rede.
- `modu-live-services.ts` inicia esses adaptadores e publica métricas em `state.legacyDiagnostics`.
- `modu-engine-runtime.ts` continua conectando `TriggerManager`, `ConditionEvaluator`, `VariableStore` e `EventEmitter` ao interpretador parcial dos blocos antigos. `modu-actor-runtime.ts` continua conectando `AttributeManager`, `AIComponent`, `Entity`, `Vec2`, `TileMap` e `Pathfinding`.
- Os 79 arquivos oficiais em `engine/modu-vendor/engine/core/` permanecem separados e editáveis; não são colapsados em um arquivo gigante nem repetidos neste overlay.

## Módulos que ficam disponíveis, mas não são iniciados por design

`Engine/LocalGameSession/InMemoryTransport` criariam uma segunda sessão/rede ao lado do modd.io; `PhysicsWorld3d/RigidBody3d/MapPhysics3d` são do backend Rapier 3D, não da física 2D deste jogo; `Serializer` depende de MessagePack que não está declarado neste projeto; `ScriptEngine/ActionRunner` pode executar blocos pela segunda vez; `Sandbox/JsonCompat` geram código e não devem ser executados dentro do sandbox de segurança; `GameLoader` depende do singleton `Engine`; `GameDenormalizer` é para export 3D; `TimeSynchronizer` precisa de ping/pong real.

Os arquivos desses módulos não são deletados. Eles continuam disponíveis para integração futura quando houver um ponto de integração compatível, mas não são falsamente apresentados como parte ativa da simulação.

## Prova no jogo

O painel `MODU MODULAR R2` precisa mostrar `SIM R2 ACTIVE`, números de modelos, snapshots e inputs. Se disser `CLIENT R2 LOADED / SIM R2 NOT ACTIVE`, o cliente novo foi publicado, mas o `sim.ts` compilado no modd.io não é o desta atualização. Se o painel não aparecer, o cliente novo ainda não chegou à build publicada ou o Security Check não concluiu essa build.

Este overlay faz verificações estáticas no gerador; não substitui a execução do teste SDK e a verificação dentro do modd.io.

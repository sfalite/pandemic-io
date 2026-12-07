# Uso modular da Modu Engine no Pandemic.io (R3)

- Os 79 módulos oficiais permanecem separados em `engine/modu-vendor/engine/core/`.
- `sim.ts` segue sendo a única autoridade multiplayer.
- `TriggerManager`, `ConditionEvaluator`, `VariableStore`, `AttributeManager`, `AIComponent` e `Pathfinding` continuam conectados ao runtime da simulação.
- `modu-live-world.ts` e `modu-live-protocol.ts` usam os modelos de entidade, inventário, habilidades, combate, mapa, geometria, buffers de entrada, snapshots, deltas, interesse, mensagens e filtros de colisão como uma amostra modular derivada do estado oficial uma vez por segundo.
- O serviço não mantém `WeakMap` indexada pela identidade de `state`; as métricas são dados serializáveis, então não ficam presas a um objeto descartado durante replay/correção.
- `Entity.ts` usa um contador determinístico, sem `Math.random()` na árvore ativa de imports. Os atores criados pelo jogo continuam passando IDs explícitos.
- `Engine`, `LocalGameSession` e os transportes próprios não iniciam outra rede. A física 3D Rapier não substitui a física 2D. `Sandbox`/`JsonCompat` não executam código gerado.

O painel R3 mostra `SIM R3 ACTIVE` quando os diagnósticos da simulação chegam ao cliente. A geração deste ZIP é verificação estática; ainda é necessário testar/publicar no modd.io.

# Conversão e rastreabilidade

- A camada `walls` do export Tiled gera `WALL_MASK` em `sim.ts`; `1` significa GID não-zero/obstáculo.
- `client/map-data.ts` conserva os GIDs de `floor`, `walls`, `trees` e os 44 objetos de destroços.
- As regras de infecção, mutação e cura foram reescritas em estado puro serializável, usando `ctx.rng()` / `ctx.int()` e `ctx.frame`.
- Nenhum `Math.random`, timer de navegador ou relógio de parede é usado na simulação.
- Os dados de origem completos estão em `source/pandemic-io-original.json`.

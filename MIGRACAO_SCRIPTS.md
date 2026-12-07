# Relatório de integração Modu Engine v5

O interpretador executa blocos do JSON clássico dentro do estado autoritativo do modd.io. Esta lista contabiliza as definições globais e aninhadas preservadas; os diagnósticos runtime informam blocos/funções desconhecidos que ainda não têm implementação.

- Scripts globais: 54
- Scripts globais + aninhados: 90
- Tipos de Unit: 8
- Tipos de Item: 10
- Tipos de Projectile: 8
- Variáveis globais: 56
- Tipos de atributos: 5

## Blocos mais presentes (contagem de ações de primeiro nível)

- `condition`: 53
- `setVariable`: 41
- `runScript`: 13
- `forAllEntities`: 9
- `forAllUnits`: 6
- `setEntityVariable`: 6
- `stopUsingItem`: 5
- `startUsingItem`: 5
- `dropItemAtPosition`: 5
- `playSoundAtPosition`: 4
- `setFadingTextOfUnit`: 3
- `createUnitAtPosition`: 2
- `playerCameraTrackUnit`: 2
- `assignPlayerType`: 2
- `setPlayerVariable`: 2
- `showUiTextForPlayer`: 2
- `forAllPlayers`: 2
- `forAllProjectiles`: 2

## Inventário dos scripts

| Escopo | ID | Nome | Blocos (ações + condições) |
|---|---|---|---:|
| global | playerJoins | player joins | 15 |
| global | playerLeaves | player leaves | 8 |
| global | initialize | initialize | 22 |
| global | WVBs9bnDrR | when unit attribute gets 0 | 42 |
| global | 6N8MViQVRT | every second | 92 |
| global | pkpfwxzVIi | every tick | 34 |
| global | jnmXfjvoSW | infects tempUnit | 7 |
| global | 6sJRAmZBLk | chat commands | 12 |
| global | PjyHxZrDLB | when unit starts touching projectile | 32 |
| global | D4Mfwy25af | D4Mfwy25af | 0 |
| global | 2m0N0hOKs7 | 2m0N0hOKs7 | 0 |
| global | VqPG0zTXUl | VqPG0zTXUl | 0 |
| global | k2D3Xn9gX8 | k2D3Xn9gX8 | 0 |
| global | b0U09BDVgD | start | 15 |
| global | 2raPSTUoql | game over | 14 |
| global | kEh9AZJxO1 | reset | 40 |
| global | HrnmB2O6OO | when unit uses item | 43 |
| global | lkFtDpBzMJ | open shop | 1 |
| global | g3Qm9Tm6E5 | makes tempUnit cough | 5 |
| global | jGeGPiymeC | jGeGPiymeC | 0 |
| global | CUZYqJkkRF | when unit gets attacked | 24 |
| global | aJdS6TlDU6 | aJdS6TlDU6 | 0 |
| global | t2gObExx3g | makes tempUnit vomits | 7 |
| global | y9JTSV8WDP | makes tempUnit poops diarreia | 9 |
| global | Tv4074YMAh | reset tempUnit symptom | 2 |
| global | 6qfr2XvHhC | makes tempUnit sneezes | 5 |
| global | 4mUJBK1adA | F - user chat | 2 |
| global | rYarSFClx5 | send user chat message | 42 |
| global | lDotEjSjD3 | when projectile attribute gets 0 | 2 |
| global | y2uZz9L4w2 | y2uZz9L4w2 | 0 |
| global | ROvIJ2UYAk | ROvIJ2UYAk | 0 |
| global | fHFzGO00nC | fHFzGO00nC | 0 |
| global | g8VJnkMjka | g8VJnkMjka | 0 |
| global | quwgy9i2eT | quwgy9i2eT | 0 |
| global | JzIkM59B6H | send tempPlayer info to playerObject | 31 |
| global | DYeDB71v9j | debugging | 18 |
| global | rXk0sPdNNB | P - open admin panel | 2 |
| global | No2aMkJHz7 | remove tempPlayer info in playerObject | 6 |
| global | LcY2AEd6Ca | LcY2AEd6Ca | 0 |
| global | MrvkI3FVwT | send tempPlayer chat message to chatLog | 8 |
| global | yRT1xiitR6 | send guest user chat message to guestChatLog | 8 |
| global | Sejq8IIzp5 | Sejq8IIzp5 | 0 |
| global | bKUbiV2uzk | bKUbiV2uzk | 0 |
| global | 3UJJAk103z | open debug | 2 |
| global | 3ClmZakY6e | open chat log | 2 |
| global | mxscFYhFX0 | open guest chat log | 2 |
| global | wTX4jU92QI | wTX4jU92QI | 0 |
| global | Cyar8oJYkZ | when server shuts down | 3 |
| global | F3jNLp2Z29 | every render frame tick | 8 |
| global | onETmYuDMU | every 1 millisecond | 12 |
| global | wqfn16gPGA | spawn civilians | 4 |
| global | pCgbaOX7FE | choose a difficulty | 25 |
| global | rxKbY93AHI | respawn | 7 |
| global | XYcBYWzX6R | spawn debris | 9 |
| unit | unit:homie:DOrbWp0AGz | stop using item | 1 |
| unit | unit:homie:YFeMQ20gBX | start using item | 1 |
| unit | unit:homie:YnK58YN6ZD | unit:homie:YnK58YN6ZD | 0 |
| unit | unit:homie:w2VrnZHyom | pick up item | 18 |
| unit | unit:homie:yP67J1MMRN | drop item | 1 |
| unit | unit:homie:YhWWG2jECo | unit:homie:YhWWG2jECo | 0 |
| unit | unit:homie:BtryhhukJu | every second | 19 |
| unit | unit:homie:I73EoXWq7h | every tick | 1 |
| unit | unit:e4lOxYfOVw:DOrbWp0AGz | stop using item | 1 |
| unit | unit:e4lOxYfOVw:YFeMQ20gBX | start using item | 1 |
| unit | unit:e4lOxYfOVw:YnK58YN6ZD | unit:e4lOxYfOVw:YnK58YN6ZD | 0 |
| unit | unit:e4lOxYfOVw:w2VrnZHyom | pick up item | 3 |
| unit | unit:e4lOxYfOVw:yP67J1MMRN | drop item | 1 |
| unit | unit:e4lOxYfOVw:1aMU8hSeQr | every second | 19 |
| unit | unit:e4lOxYfOVw:A3T0xTCbAj | every tick | 1 |
| unit | unit:e4lOxYfOVw:Kv2t43aTys | unit:e4lOxYfOVw:Kv2t43aTys | 0 |
| unit | unit:FXqW7gMMlh:DOrbWp0AGz | stop using item | 1 |
| unit | unit:FXqW7gMMlh:YFeMQ20gBX | start using item | 6 |
| unit | unit:FXqW7gMMlh:YnK58YN6ZD | unit:FXqW7gMMlh:YnK58YN6ZD | 0 |
| unit | unit:FXqW7gMMlh:w2VrnZHyom | pick up item | 3 |
| unit | unit:FXqW7gMMlh:yP67J1MMRN | drop item | 1 |
| unit | unit:cZkliMrtkp:DOrbWp0AGz | stop using item | 1 |
| unit | unit:cZkliMrtkp:YFeMQ20gBX | start using item | 1 |
| unit | unit:cZkliMrtkp:YnK58YN6ZD | unit:cZkliMrtkp:YnK58YN6ZD | 0 |
| unit | unit:cZkliMrtkp:w2VrnZHyom | pick up item | 3 |
| unit | unit:cZkliMrtkp:yP67J1MMRN | drop item | 1 |
| unit | unit:nSlfuOYpRj:DOrbWp0AGz | stop using item | 1 |
| unit | unit:nSlfuOYpRj:YFeMQ20gBX | start using item | 1 |
| unit | unit:nSlfuOYpRj:YnK58YN6ZD | unit:nSlfuOYpRj:YnK58YN6ZD | 0 |
| unit | unit:nSlfuOYpRj:w2VrnZHyom | pick up item | 3 |
| unit | unit:nSlfuOYpRj:yP67J1MMRN | drop item | 1 |
| item | item:gixcyDuaMJ:FkStfy1SPU | when used | 4 |
| item | item:4c74RGX3Wa:FkStfy1SPU | when used | 4 |
| projectile | projectile:0svf3HMF6i:sCaHLnO8Wr | destroy on wall collision | 1 |
| projectile | projectile:0svf3HMF6i:vxnNSfC9MY | destroy on unit collision | 2 |
| projectile | projectile:p0KgcXgJei:228NLX5CIq | destroy on projectile collision | 4 |

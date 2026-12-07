# Relatório de migração de scripts do Pandemic.io

Este relatório inclui scripts globais e scripts aninhados em Unit, Item, Projectile e Player. Preservar a árvore JSON não é o mesmo que executá-la: os comportamentos centrais mapeados usam handlers determinísticos nativos; scripts legados de UI/admin/chat e blocos sem equivalente seguro permanecem identificados como pendentes.

- Scripts globais no backup: 54
- Scripts globais + aninhados listados: 90
- Scripts aninhados: 36

| Escopo | ID | Script | Estado | Blocos originais |
|---|---|---|---|---:|
| global | playerJoins | player joins | Portado nativamente | 15 |
| global | playerLeaves | player leaves | Portado nativamente | 8 |
| global | initialize | initialize | Portado nativamente | 22 |
| global | WVBs9bnDrR | when unit attribute gets 0 | Portado parcialmente | 42 |
| global | 6N8MViQVRT | every second | Portado parcialmente | 92 |
| global | pkpfwxzVIi | every tick | Portado parcialmente | 34 |
| global | jnmXfjvoSW | infects tempUnit | Portado nativamente | 7 |
| global | 6sJRAmZBLk | chat commands | Preservado; falta portar | 12 |
| global | PjyHxZrDLB | when unit starts touching projectile | Portado parcialmente | 32 |
| global | D4Mfwy25af | D4Mfwy25af | Preservado; falta portar | 0 |
| global | 2m0N0hOKs7 | 2m0N0hOKs7 | Preservado; falta portar | 0 |
| global | VqPG0zTXUl | VqPG0zTXUl | Preservado; falta portar | 0 |
| global | k2D3Xn9gX8 | k2D3Xn9gX8 | Preservado; falta portar | 0 |
| global | b0U09BDVgD | start | Portado nativamente | 15 |
| global | 2raPSTUoql | game over | Preservado; falta portar | 14 |
| global | kEh9AZJxO1 | reset | Preservado; falta portar | 40 |
| global | HrnmB2O6OO | when unit uses item | Portado parcialmente | 43 |
| global | lkFtDpBzMJ | open shop | Preservado; falta portar | 1 |
| global | g3Qm9Tm6E5 | makes tempUnit cough | Preservado; falta portar | 5 |
| global | jGeGPiymeC | jGeGPiymeC | Preservado; falta portar | 0 |
| global | CUZYqJkkRF | when unit gets attacked | Portado parcialmente | 24 |
| global | aJdS6TlDU6 | aJdS6TlDU6 | Preservado; falta portar | 0 |
| global | t2gObExx3g | makes tempUnit vomits | Preservado; falta portar | 7 |
| global | y9JTSV8WDP | makes tempUnit poops diarreia | Preservado; falta portar | 9 |
| global | Tv4074YMAh | reset tempUnit symptom | Preservado; falta portar | 2 |
| global | 6qfr2XvHhC | makes tempUnit sneezes | Preservado; falta portar | 5 |
| global | 4mUJBK1adA | F - user chat | Preservado; falta portar | 2 |
| global | rYarSFClx5 | send user chat message | Preservado; falta portar | 42 |
| global | lDotEjSjD3 | when projectile attribute gets 0 | Portado parcialmente | 2 |
| global | y2uZz9L4w2 | y2uZz9L4w2 | Preservado; falta portar | 0 |
| global | ROvIJ2UYAk | ROvIJ2UYAk | Preservado; falta portar | 0 |
| global | fHFzGO00nC | fHFzGO00nC | Preservado; falta portar | 0 |
| global | g8VJnkMjka | g8VJnkMjka | Preservado; falta portar | 0 |
| global | quwgy9i2eT | quwgy9i2eT | Preservado; falta portar | 0 |
| global | JzIkM59B6H | send tempPlayer info to playerObject | Preservado; falta portar | 31 |
| global | DYeDB71v9j | debugging | Preservado; falta portar | 18 |
| global | rXk0sPdNNB | P - open admin panel | Preservado; falta portar | 2 |
| global | No2aMkJHz7 | remove tempPlayer info in playerObject | Preservado; falta portar | 6 |
| global | LcY2AEd6Ca | LcY2AEd6Ca | Preservado; falta portar | 0 |
| global | MrvkI3FVwT | send tempPlayer chat message to chatLog | Preservado; falta portar | 8 |
| global | yRT1xiitR6 | send guest user chat message to guestChatLog | Preservado; falta portar | 8 |
| global | Sejq8IIzp5 | Sejq8IIzp5 | Preservado; falta portar | 0 |
| global | bKUbiV2uzk | bKUbiV2uzk | Preservado; falta portar | 0 |
| global | 3UJJAk103z | open debug | Preservado; falta portar | 2 |
| global | 3ClmZakY6e | open chat log | Preservado; falta portar | 2 |
| global | mxscFYhFX0 | open guest chat log | Preservado; falta portar | 2 |
| global | wTX4jU92QI | wTX4jU92QI | Preservado; falta portar | 0 |
| global | Cyar8oJYkZ | when server shuts down | Preservado; falta portar | 3 |
| global | F3jNLp2Z29 | every render frame tick | Preservado; falta portar | 8 |
| global | onETmYuDMU | every 1 millisecond | Preservado; falta portar | 12 |
| global | wqfn16gPGA | spawn civilians | Portado parcialmente | 4 |
| global | pCgbaOX7FE | choose a difficulty | Portado nativamente | 25 |
| global | rxKbY93AHI | respawn | Portado parcialmente | 7 |
| global | XYcBYWzX6R | spawn debris | Portado nativamente | 9 |
| unit | unit:homie:DOrbWp0AGz | stop using item | Preservado; falta portar | 1 |
| unit | unit:homie:YFeMQ20gBX | start using item | Preservado; falta portar | 1 |
| unit | unit:homie:YnK58YN6ZD | YnK58YN6ZD | Preservado; falta portar | 0 |
| unit | unit:homie:w2VrnZHyom | pick up item | Preservado; falta portar | 18 |
| unit | unit:homie:yP67J1MMRN | drop item | Preservado; falta portar | 1 |
| unit | unit:homie:YhWWG2jECo | YhWWG2jECo | Preservado; falta portar | 0 |
| unit | unit:homie:BtryhhukJu | every second | Preservado; falta portar | 19 |
| unit | unit:homie:I73EoXWq7h | every tick | Preservado; falta portar | 1 |
| unit | unit:e4lOxYfOVw:DOrbWp0AGz | stop using item | Preservado; falta portar | 1 |
| unit | unit:e4lOxYfOVw:YFeMQ20gBX | start using item | Preservado; falta portar | 1 |
| unit | unit:e4lOxYfOVw:YnK58YN6ZD | YnK58YN6ZD | Preservado; falta portar | 0 |
| unit | unit:e4lOxYfOVw:w2VrnZHyom | pick up item | Preservado; falta portar | 3 |
| unit | unit:e4lOxYfOVw:yP67J1MMRN | drop item | Preservado; falta portar | 1 |
| unit | unit:e4lOxYfOVw:1aMU8hSeQr | every second | Preservado; falta portar | 19 |
| unit | unit:e4lOxYfOVw:A3T0xTCbAj | every tick | Preservado; falta portar | 1 |
| unit | unit:e4lOxYfOVw:Kv2t43aTys | Kv2t43aTys | Preservado; falta portar | 0 |
| unit | unit:FXqW7gMMlh:DOrbWp0AGz | stop using item | Preservado; falta portar | 1 |
| unit | unit:FXqW7gMMlh:YFeMQ20gBX | start using item | Preservado; falta portar | 6 |
| unit | unit:FXqW7gMMlh:YnK58YN6ZD | YnK58YN6ZD | Preservado; falta portar | 0 |
| unit | unit:FXqW7gMMlh:w2VrnZHyom | pick up item | Preservado; falta portar | 3 |
| unit | unit:FXqW7gMMlh:yP67J1MMRN | drop item | Preservado; falta portar | 1 |
| unit | unit:cZkliMrtkp:DOrbWp0AGz | stop using item | Preservado; falta portar | 1 |
| unit | unit:cZkliMrtkp:YFeMQ20gBX | start using item | Preservado; falta portar | 1 |
| unit | unit:cZkliMrtkp:YnK58YN6ZD | YnK58YN6ZD | Preservado; falta portar | 0 |
| unit | unit:cZkliMrtkp:w2VrnZHyom | pick up item | Preservado; falta portar | 3 |
| unit | unit:cZkliMrtkp:yP67J1MMRN | drop item | Preservado; falta portar | 1 |
| unit | unit:nSlfuOYpRj:DOrbWp0AGz | stop using item | Preservado; falta portar | 1 |
| unit | unit:nSlfuOYpRj:YFeMQ20gBX | start using item | Preservado; falta portar | 1 |
| unit | unit:nSlfuOYpRj:YnK58YN6ZD | YnK58YN6ZD | Preservado; falta portar | 0 |
| unit | unit:nSlfuOYpRj:w2VrnZHyom | pick up item | Preservado; falta portar | 3 |
| unit | unit:nSlfuOYpRj:yP67J1MMRN | drop item | Preservado; falta portar | 1 |
| item | item:gixcyDuaMJ:FkStfy1SPU | when used | Preservado; falta portar | 4 |
| item | item:4c74RGX3Wa:FkStfy1SPU | when used | Preservado; falta portar | 4 |
| projectile | projectile:0svf3HMF6i:sCaHLnO8Wr | destroy on wall collision | Preservado; falta portar | 1 |
| projectile | projectile:0svf3HMF6i:vxnNSfC9MY | destroy on unit collision | Preservado; falta portar | 2 |
| projectile | projectile:p0KgcXgJei:228NLX5CIq | destroy on projectile collision | Preservado; falta portar | 4 |

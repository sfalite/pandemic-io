# Modu Engine vendored sources

Estes arquivos são cópias dos módulos TypeScript oficiais de https://github.com/moddio/modu-engine, mantidas nas pastas originais para preservar os imports relativos. A simulação e rede da sala publicada continuam sob controle de `@moddio/sim`. Não inicialize `LocalGameSession`/transportes próprios dentro da sala modd.io; eles são disponibilizados por `engine/modu-engine-facade.ts` para integração explícita fora da autoridade atual.

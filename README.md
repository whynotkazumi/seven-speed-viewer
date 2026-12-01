# SEVEN SPEED BA — Visualizador 3D

> Release técnica: **v1.10.0** · Atualizado em 30/11/2026

**Versão do projeto: 1.10.0**  
**Produto:** experiência interativa de apresentação do veículo da SEVEN SPEED BA  
**Tecnologia principal:** Three.js, GLTFLoader e MediaPipe Tasks Vision

O projeto é uma aplicação web estática. O navegador baixa o arquivo GLB do veículo, interpreta geometria, materiais e texturas com Three.js e monta uma cena WebGL interativa. O visitante pode explorar o modelo com mouse, touch, teclado ou gestos das mãos. A aplicação não necessita de API própria, banco de dados ou autenticação.

> **Sobre as imagens desta documentação:** as quatro pranchas em `docs/screenshots/` são composições ilustrativas feitas para explicar a organização visual e os controles. Elas usam a identidade visual e o poster real de compatibilidade incluído no projeto. Não são capturas de uma sessão WebGL/webcam em execução nem substituem a aparência exata que pode variar conforme o tamanho da tela e o hardware.

---

## 1. Visão geral

O visualizador combina uma área de apresentação 3D, um painel lateral de controle e uma seção explicativa. A interface utiliza a identidade da SEVEN SPEED, com vermelho `#FE0002`, preto, cinza e branco.

![Visão geral do site em desktop](docs/screenshots/01-visao-geral-desktop.png)

A área 3D é o elemento principal da página. O restante da interface permite iniciar a câmera, controlar a rotação, ajustar a visualização, registrar uma cinemática e acessar ferramentas de inspeção. O modelo pode ser usado sem câmera: mouse, toque e teclado continuam disponíveis.

### Capacidades centrais

- Visualização do modelo do carro a partir de um arquivo `.glb` local ao projeto.
- Rotação, zoom, centralização e rotação automática.
- Controle por uma ou duas mãos, opcional e iniciado somente após ação explícita do visitante.
- Modo de tela cheia completo e modo somente modelo.
- Comparação de duas vistas com câmeras independentes ou sincronizadas.
- Cinemática feita a partir de pontos de observação salvos pelo visitante.
- Plano de corte nos eixos X, Y e Z e isolamento de malhas.
- Temas claro/escuro, português/inglês/espanhol e preferências de acessibilidade.
- Coordenação de preferências e bloqueio de câmera entre abas da mesma origem.
- Atualização de arquivos publicada via revalidação HTTP e Service Worker.

---

## 2. Executar localmente

### Requisitos

- Windows, macOS ou Linux.
- Python 3.8 ou superior.
- Navegador atualizado com WebGL.
- Conexão à internet para buscar Three.js, MediaPipe Tasks Vision e o modelo de mãos na CDN/servidor de modelos.
- Permissão de câmera, se for utilizar gestos.

O servidor Python não necessita de pacotes de terceiros.

### Windows

1. Extraia o ZIP do projeto para uma pasta comum, por exemplo `C:\Projetos\seven-speed-viewer`.
2. Abra o PowerShell dentro dessa pasta.
3. Execute:

```powershell
py server.py
```

4. Acesse:

```text
http://localhost:8080
```

Para escolher outra porta ou interface de rede:

```powershell
py server.py --host 127.0.0.1 --port 8081
```

Encerre o servidor com `Ctrl+C`. O script captura a interrupção normal e fecha o socket sem apresentar traceback de erro.

### Por que não abrir `index.html` diretamente?

O visualizador requisita o modelo e os módulos por HTTP(S). O carregamento de módulos ES, WebGL e recursos de câmera é restringido quando a página é aberta por um caminho de arquivo local. O código detecta esse protocolo antes de iniciar o fallback em vídeo e mostra uma página própria com instruções para abrir a aplicação em `localhost` ou em HTTPS.

**Não copie o caminho do disco para o navegador e não use links `file:///`.** O arquivo do carro deve ser servido como recurso HTTP em `assets/seven-speed-car.glb`. Se a página for aberta diretamente pelo Explorer/Finder, o navegador exibirá a mensagem de segurança e não tentará buscar o modelo por um caminho `file://`.

### Publicação

O projeto inclui configurações para:

- **Vercel:** `vercel.json`.
- **Netlify:** `netlify.toml` e `_headers`.
- **Servidor local ou outro servidor estático:** `server.py` serve como referência de cabeçalhos.

Publique a pasta do projeto mantendo a hierarquia de diretórios. A câmera requer HTTPS em produção; `localhost` é tratado pelos navegadores como contexto seguro para desenvolvimento.

---

## 3. Como o modelo 3D é realmente carregado

O arquivo principal é `assets/seven-speed-car.glb`.

| Propriedade verificada | Valor |
|---|---:|
| Tamanho do arquivo | 22.719.012 bytes (~22,7 MB) |
| Formato | glTF Binary 2.0 (`glTF`) |
| Nós | 30 |
| Malhas glTF | 30 |
| Materiais | 22 |
| Animações embutidas | 0 |
| Referências externas no JSON glTF | 0 |

O GLB é autocontido: as texturas e os dados binários estão incorporados no próprio arquivo. Portanto, o carregamento normal do modelo não precisa procurar imagens auxiliares ou outros arquivos `.bin` ao lado do GLB.

### Pipeline de carregamento

1. `src/main.js` resolve `./assets/seven-speed-car.glb` a partir de `document.baseURI`, produzindo uma URL HTTP(S) explícita.
2. O código recusa protocolos diferentes de HTTP e HTTPS. Isso evita que o carregador tente buscar o veículo por uma URL de arquivo local.
3. A requisição usa `fetch()` com credenciais da mesma origem e revalidação de cache.
4. Quando o navegador oferece `ReadableStream`, o arquivo é recebido em blocos. Cada bloco atualiza o progresso visual e o valor acessível do `progressbar`.
5. A resposta HTTP, o tipo de conteúdo e os quatro bytes iniciais (`glTF`) são verificados. Isso evita interpretar uma página HTML de erro ou uma resposta JSON como se fosse o carro.
6. A transferência possui timeout de 55 segundos. Uma requisição anterior é abortada quando uma nova tentativa de carregamento começa.
7. Em falhas transitórias de rede ou respostas HTTP 5xx, há uma repetição automática com parâmetro de cache-busting.
8. O `ArrayBuffer` validado é entregue a `GLTFLoader.parse()`. O projeto não usa `GLTFLoader.load()` com caminho de disco.
9. A cena é centralizada e dimensionada para o palco. As malhas e materiais originais são preservados; os ajustes de anisotropia dependem do perfil de desempenho.
10. A cena secundária usada pela comparação é criada a partir do modelo carregado, evitando uma segunda transferência do GLB.

O processo está em `src/main.js`, nas funções `fetchGLBBuffer()`, `loadModel()` e `handleLoadedGLTF()`.

### Erros e recuperação

- **URL local:** instrui a executar `py server.py` e acessar `localhost` ou HTTPS.
- **HTTP 404/arquivo ausente:** informa que o servidor não entregou o GLB esperado.
- **Resposta incorreta:** a validação de assinatura detecta HTML/JSON ou bytes incompatíveis.
- **Timeout:** apresenta uma mensagem para verificar a conexão e tentar novamente.
- **Falha transitória:** uma repetição é realizada automaticamente quando apropriado.
- **WebGL context lost:** o estado é exibido ao visitante; quando o navegador restaura o contexto, o carregamento do modelo é iniciado novamente.
- **Falha persistente:** o botão “Tentar novamente” inicia um novo ciclo de carregamento.

O vídeo de compatibilidade (`assets/car-compatibility-loop.mp4`) não substitui o 3D em uma visita normal. Ele é utilizado somente pelo fluxo de fallback quando a experiência WebGL não consegue iniciar.

---

## 4. Cena, renderização e qualidade

A cena é criada em `createScene()` dentro de `src/main.js`.

- **Engine:** Three.js `0.160.0`, via import map apontando para uma versão fixada no jsDelivr.
- **Carregador:** `GLTFLoader` do mesmo release do Three.js.
- **Câmera:** `PerspectiveCamera`; a comparação mantém duas câmeras e calcula o aspecto para cada viewport.
- **Comparação:** usa o mesmo conteúdo 3D na cena principal e em uma cópia de grupo para permitir orientações independentes sem baixar o GLB novamente.
- **Ambiente:** `RoomEnvironment` e `PMREMGenerator` produzem reflexos de estúdio em runtime, sem HDR externo pesado.
- **Iluminação:** luz hemisférica, luz direcional principal e luz traseira neutra.
- **Contato com o chão:** plano com `ShadowMaterial`, grid discreto e fog leve.
- **Clipping:** `THREE.Plane` e `renderer.localClippingEnabled` controlam o plano de corte sem modificar os bytes do GLB.
- **Seleção/isolamento:** a lista de peças utiliza índices genéricos de malhas, não nomes inventados de componentes.
- **Qualidade de textura:** anisotropia e pixel ratio são limitados pelo perfil selecionado e pelos recursos reportados pelo navegador.

![Visualizador em modo somente modelo](docs/screenshots/02-visualizador-tela-cheia.png)

### Perfis de performance

Em Configurações → Performance, o visitante escolhe:

- **Automática:** estima o perfil inicial com base em memória aproximada, quantidade de núcleos e capacidade máxima de textura reportada pelo navegador. Enquanto a aplicação roda, a média de frame time permite reduzir ou aumentar o perfil gradualmente.
- **Muito Baixo:** menor pixel ratio, sombras desligadas e menor custo de renderização.
- **Baixo:** qualidade reduzida para dispositivos modestos.
- **Padrão:** equilíbrio recomendado e comportamento de referência.
- **Alto:** mais qualidade visual e maior filtragem anisotrópica.
- **Ultra:** utiliza os limites de textura e pixel ratio mais altos permitidos pelo dispositivo.

Os valores reportados pelo navegador são estimativas, não uma medição exata da GPU. O perfil Automático usa também o comportamento real dos frames para ajustar a qualidade durante a sessão.

---

## 5. Como interagir com o carro

![Área do visualizador com as ferramentas de inspeção](docs/screenshots/04-inspecao-e-gestos.png)

### Mouse, touch e teclado

| Entrada | Ação |
|---|---|
| Arrastar com mouse | Girar o modelo |
| Arrastar com um dedo | Girar o modelo; a área mantém `touch-action: pan-y` conforme o controle implementado |
| Roda do mouse | Aproximar ou afastar |
| Pinça touchscreen | Ajustar zoom |
| Botões `−` e `+` | Ajustar zoom em passos |
| `0` ou `R` | Centralizar/repor a vista |
| `A` ou `Espaço` | Alternar rotação automática |
| `F` | Alternar tela cheia do modelo |
| Setas | Girar o modelo quando o viewport está focado |
| `+` / `−` | Zoom quando o viewport está focado |

A interação manual suspende temporariamente a rotação automática para que o modelo não dispute o controle com a pessoa.

### Câmera e gestos

A câmera não é ativada automaticamente. O visitante precisa pressionar **Ativar câmera** e conceder permissão no navegador.

| Gesto reconhecido | Função descrita na interface |
|---|---|
| Palma aberta | Rotação e aproximação por uma mão |
| Duas mãos | Zoom e orientação combinados |
| Polegar | Recentralizar a visualização |
| Punho fechado | Alternar a rotação automática |
| V de paz | Aplicar aproximação pontual |
| Pinça | Aproximação gradual |

O vídeo é mostrado na prévia, quando habilitada, e os landmarks são processados no navegador. Esta aplicação não envia os frames da webcam para uma API própria.

### Configuração do dispositivo

A interface permite escolher câmera, resolução preferida, espelhamento, posição e tamanho da prévia. O navegador pode ajustar a resolução real conforme o hardware e as permissões do dispositivo. Ocultar a prévia não encerra a câmera nem desativa o tracking.

![Painel de controles, câmera e gestos](docs/screenshots/01-visao-geral-desktop.png)

---

## 6. Rastreamento com MediaPipe Tasks Vision

O tracking está implementado com `@mediapipe/tasks-vision@1.2.3`, importado sob demanda: o módulo só é carregado quando a pessoa ativa a câmera.

### Inicialização

1. O código solicita a câmera com `getUserMedia()` e restrições de resolução/frequência.
2. A aplicação adquire um bloqueio de câmera entre abas quando a plataforma oferece Web Locks; em outros casos, usa um registro temporário em `localStorage` com heartbeat.
3. `FilesetResolver` prepara os recursos WASM do MediaPipe.
4. `HandLandmarker` é criado em `runningMode: 'VIDEO'`, com até duas mãos.
5. O delegate GPU é tentado primeiro. Se a criação falhar, a inicialização é repetida com CPU.
6. `requestVideoFrameCallback()` agenda a inferência por novos frames. Navegadores sem esse método usam um temporizador como fallback.
7. Um canvas de inferência reduz a imagem antes do `detectForVideo()`, enquanto a prévia usa o vídeo da câmera.

### Estabilização

- `One Euro Filter` suaviza os landmarks sem impor o mesmo atraso em todos os movimentos.
- Votação de uma janela curta e histerese reduzem oscilações entre classificações próximas.
- Os limiares geométricos levam em conta medidas da palma.
- `handedness` ajuda a manter a identificação esquerda/direita mais consistente.
- A sensibilidade baixa/normal/alta ajusta a resposta dos gestos.
- Amostras pequenas da prévia permitem detectar luminosidade insuficiente, mão parcialmente fora do quadro e necessidade de aproximar a mão.

A inferência roda na thread principal nesta versão. Não há Worker de inferência ativo. O custo é controlado com carregamento tardio, downscale, processamento de frames novos e cadência condicionada ao perfil de performance.

---

## 7. Cinemática, comparação e inspeção

### Cinemática

A pessoa pode gravar até 12 posições da vista, atribuir nome a cada ponto e reproduzir a sequência em loop. Os pontos são ângulos/zoom da câmera, não animações embutidas no GLB. A lista fica salva localmente no navegador.

### Comparação de vistas

- Desktop: viewport dividido em duas metades.
- Cada metade tem uma câmera independente.
- **Sincronizar** aplica a movimentação às duas vistas.
- **Separar** devolve o controle independente.
- Mobile: as vistas são alternadas em um mesmo viewport, em vez de reduzir cada uma a uma coluna estreita.
- A comparação usa o modelo já carregado; não realiza um segundo download do GLB.

### Plano de corte

A ferramenta INSPECIONAR habilita um plano X, Y ou Z. O slider altera a posição do plano em runtime. **Remover corte** desativa o clipping e restaura a visualização. A operação não grava mudanças no arquivo.

### Isolamento de malhas

A malha pode ser selecionada na lista numerada ou por clique no modelo. A função de isolamento oculta as outras malhas e **Mostrar todas** restaura a visibilidade original. Como a maior parte do GLB não contém nomes descritivos confiáveis, a interface evita dar nomes sem comprovação às peças.

---

## 8. Temas, idiomas e acessibilidade

![Painel de configurações](docs/screenshots/03-configuracoes-preferencias.png)

- **Tema:** claro, escuro ou automático de acordo com o sistema.
- **Idioma:** português do Brasil (principal), inglês e espanhol. O modo automático usa o idioma do navegador quando compatível e recua para pt-BR.
- **Preferências:** escolhas são guardadas localmente e sincronizadas entre abas da mesma origem.
- **Acessibilidade:** texto ampliado, contraste reforçado e redução de animações/movimentos.
- **Teclado:** foco visível e atalhos do viewport. O painel de configurações gerencia o foco ao abrir e devolver o foco ao ser fechado.
- **Movimento reduzido:** transições e scroll mobile respeitam `prefers-reduced-motion`/a preferência definida no painel.

---

## 9. Coordenação entre abas

Abas abertas na mesma origem comunicam-se por `BroadcastChannel`. O mecanismo de `storage` serve como fallback e como persistência curta para alguns estados.

- Mudanças em tema, idioma, acessibilidade, performance, sensibilidade de gestos e preferências da câmera são propagadas sem recarregar.
- Uma aba que já utiliza a câmera mantém a exclusividade do dispositivo. As demais mostram o estado **CÂMERA EM USO EM OUTRA ABA**.
- O encerramento da aba libera tracks da câmera e publica o estado de liberação.
- O estado de cinemática em execução é comunicado às outras abas por mensagens com validade temporal; não é uma sincronização frame a frame da trajetória.

As abas precisam estar no mesmo domínio/origem. A comunicação não atravessa domínios diferentes.

---

## 10. Atualização automática e cache

O registro do Service Worker está em `src/update-register.js`; a estratégia de cache está em `sw.js`.

- A aplicação registra `sw.js` em origens HTTP(S) seguras.
- `updateViaCache: 'none'` solicita a verificação do script do Service Worker sem depender do cache HTTP do navegador.
- Há uma checagem de atualização no registro inicial, quando a aba volta a ficar visível e a cada 20 minutos enquanto a página está ativa.
- O Service Worker usa **network-first** para arquivos da mesma origem: tenta a rede, atualiza a cópia no Cache Storage e usa a cópia local quando a rede falha.
- A ativação remove caches de shell antigos com o prefixo `seven-speed-shell-`.
- Quando um Service Worker atualizado substitui outro que já controlava a página, a aba é recarregada para aplicar o novo shell.
- O servidor e os arquivos de deploy enviam instruções para revalidar HTML, CSS, JavaScript e recursos publicados.

Isso elimina a necessidade normal de pedir ao visitante que limpe cache, cookies ou armazenamento. A atualização depende de a hospedagem publicar os novos arquivos na mesma origem e de o navegador conseguir consultar o servidor. Uma aba offline não pode receber uma versão que ainda não baixou.

### Publicar uma nova versão

1. Atualize os arquivos do projeto.
2. Execute `npm run release -- 1.9.1` para atualizar os identificadores técnicos; depois escreva as notas em ambos os changelogs e rode os testes.
3. Acrescente uma entrada no topo de `CHANGELOG.md` e em `changelog.html`.
4. Publique novamente a pasta, sem mudar a origem do site.
5. Ao voltar à página ou na verificação periódica, o navegador encontra a nova versão e substitui o shell.

---

## 11. Console de desenvolvimento

A aplicação **não executa `console.clear()`**. O histórico do DevTools não é apagado pelo visualizador.

Para ativar os registros adicionais, abra o DevTools, selecione Console e execute:

```js
showDevLog()
```

O navegador mantém a preferência `seven-dev-log-enabled` no armazenamento local desse site. O comando cria também `window.sevenSpeedDebug(eventName, details)`, usado para emitir mensagens de diagnóstico somente quando o modo está habilitado.

Para desativar:

```js
hideDevLog()
```

A frase com espaços `show dev log` não é uma expressão JavaScript válida para digitar diretamente no console; a forma executável é `showDevLog()`.

A aplicação não tenta esconder arquivos ou impedir a inspeção do código pelo DevTools. Recursos estáticos entregues ao navegador podem ser inspecionados por definição da plataforma web.

---

## 12. Segurança e privacidade

A aplicação continua estática. Não há API própria, contas, sessão autenticada, formulários enviados a um servidor, banco de dados ou queries SQL.

### Cabeçalhos

A política é mantida nos arquivos:

- `server.py` — desenvolvimento local.
- `vercel.json` — Vercel.
- `netlify.toml` e `_headers` — Netlify.

A CSP permite folhas de estilo externas da própria origem (`style-src-elem 'self'`) e não relaxa `style-src-attr`. Os documentos públicos não contêm blocos `<style>` nem atributos `style=`. O import map possui hash SHA-256 explícito em `script-src`.

Outros cabeçalhos incluem `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` e `Permissions-Policy`.

### Dados e câmera

- A câmera só inicia depois de interação e permissão do visitante.
- O vídeo é processado no navegador; não é enviado a um servidor da aplicação.
- Preferências de tema, idioma, performance, câmera, vista e cinemática são locais.
- O consentimento opcional permanece desativado por padrão; não há fornecedor de analytics ou marketing ativo.
- O registro de consentimento pode ser cifrado localmente com Web Crypto quando disponível. Isso não é criptografia de uma sessão de servidor.

Por não existir backend, proteções como cookies HttpOnly de sessão, queries SQL parametrizadas, rate limiting de API, bot protection server-side e autorização por usuário não são aplicáveis no estado atual. Não devem ser simuladas somente no navegador.

---

## 13. Preferências universais e comportamento entre páginas

As preferências do site usam as mesmas chaves de armazenamento em todas as páginas da mesma origem:

- `seven-theme`: `system`, `light` ou `dark`;
- `seven-language`: `auto`, `pt-BR`, `en` ou `es`;
- `seven-access-large-text`, `seven-access-high-contrast` e `seven-access-reduced-motion`.

`src/site-preferences.js` é o controlador compartilhado. O visualizador mantém seus controles completos em Configurações; o changelog apresenta o mesmo conjunto essencial em um diálogo compacto. Alterações são persistidas em `localStorage`, propagadas às outras abas pelo evento `storage` e aplicadas sem recarregar. Para futuras páginas, incluir `src/styles.css`, `src/preferences-init.js` no `<head>` e `src/site-preferences.js` com `defer`; usar os mesmos atributos `data-site-pref-text` e `data-logo-light`/`data-logo-dark` quando aplicável. Não criar chaves paralelas para preferências globais.

### Refinamentos discretos de uso — v1.10.0

1. Vistas rápidas frontal, lateral e superior com easing da câmera.
2. Retorno ao zoom padrão sem alterar a orientação atual.
3. Alternância independente da grade de referência.
4. Cópia de diagnóstico técnico local, sem telemetria ou dados pessoais.
5. Indicador de conexão online/offline.
6. Resolução da captura da câmera exibida na prévia enquanto o tracking está ativo.
7. Botões de zoom desabilitados nos limites e durante a ausência do modelo.
8. Persistência local da última vista ao ocultar a aba e ao sair da página.
9. Indicador de progresso de leitura e atalho de retorno ao topo.
10. Estados de foco consistentes e contorno visível para teclado/controle remoto.
11. Alvos de toque ampliados em telas pequenas.
12. Feedback tátil-visual discreto ao pressionar botões.
13. Estado visual inequívoco para controles desabilitados.
14. Destaque de seleção de texto coerente com a identidade vermelha.
15. Scrollbar estável para reduzir deslocamentos de layout.
16. Scroll padding para navegação por âncoras.
17. Contenção de overscroll em diálogos e na página.
18. Altura do visualizador adaptada à viewport dinâmica mobile e telas ultrawide.
19. Transições sutis em painéis, status, toasts e configurações.
20. Preferência de movimento reduzido respeitada por transições e navegação.
21. Melhor separação de superfícies, métricas, campos e controles no tema escuro.

Os três recursos removidos nesta revisão são ângulo favorito, restauração de ângulo salvo e compartilhamento/restauração de perspectiva por URL. A persistência da última vista permanece exclusivamente local.

## 14. Pipeline de qualidade, testes e release

### Testes locais

```bash
npm install
npm test
npm run test:e2e
npm run test:a11y
npm run lhci
```

`npm test` executa os testes nativos do Node e os testes unitários Vitest. Playwright abre Chromium com WebGL habilitado (SwiftShader quando não há GPU física) e verifica montagem da cena por `window.__debug`, protocolo `file:///`, fallback do GLB otimizado para o original, persistência do Service Worker offline e preferências compartilhadas entre visualizador e changelog. O teste de acessibilidade usa `@axe-core/playwright` e falha para violações axe de impacto `serious` ou `critical`.

A suíte de rede cobre GLB válido, 404, HTML disfarçado, assinatura inválida, timeout, retry HTTP 5xx e abortamento. Os testes E2E não substituem uma sessão com webcam física nem verificam a qualidade perceptual do modelo comprimido.

### Playwright e WebGL

`playwright.config.js` configura Chromium com `--enable-webgl`, `--ignore-gpu-blocklist`, `--use-gl=angle`, `--use-angle=swiftshader` e `--enable-unsafe-swiftshader`. Isso permite um teste automatizado em headless, mas a implementação pode variar entre runners; a presença do canvas sozinha não é suficiente. O sinal `window.__debug.modelReady` só fica verdadeiro após o `GLTFLoader` interpretar o GLB e adicionar o modelo à cena. `window.__debug.rendererReady` reporta se o contexto do renderer está disponível e não está perdido.

### axe-core

O teste Playwright executa axe com tags WCAG 2.0/2.1/2.2 A/AA e bloqueia apenas violações de impacto `serious` ou `critical`, conforme o gate solicitado. Avisos de menor impacto continuam aparecendo no relatório, mas não interrompem o pipeline.

### Lighthouse CI e budgets

`lighthouserc.json` mede Performance, Accessibility, Best Practices e SEO em duas execuções. Os limites de recursos estão em `lighthouse-budget.json` e são conectados pela opção `budgetPath`. Os gates de categoria são: Performance ≥ 0,68 (warning), Accessibility ≥ 0,90 (error), Best Practices ≥ 0,90 (error) e SEO ≥ 0,90 (error). Os orçamentos são limites de regressão inicial, a serem recalibrados com dados de CI; não são promessas de score em todos os dispositivos.

### Workflow unificado

`.github/workflows/quality.yml` executa instalação, checagens de sintaxe, testes Node/Vitest, validação estrutural do GLB, Playwright, axe-core e Lighthouse CI em push, pull request e execução manual. Os relatórios de Playwright e Lighthouse são publicados como artifacts do GitHub Actions por 14 dias.

### Versionamento

O script `scripts/bump-version.mjs` centraliza o número técnico em `package.json`, `index.html`, `changelog.html`, `APP_VERSION`, query strings dos recursos, `feature-flags.json` e nome do cache do Service Worker:

```bash
npm run release -- 1.10.1
```

Depois, adicionar as notas em `CHANGELOG.md` e `changelog.html`, executar as validações e escolher uma mensagem de commit nova para cada entrega. O script apenas sugere o commit; não executa operações Git.

### Feature flags

`feature-flags.json` mantém `trackingEnabled` e `optimizedModelEnabled`. O tracking continua na main thread conforme a decisão de arquitetura do projeto; não foi criado Worker de inferência. `optimizedModelEnabled` fica desligado até um GLB candidato passar por validação estrutural, renderização comparativa e testes de navegador.

## 15. Baseline GLB, compressão e rollout

### Baseline inspecionado antes das alterações

O relatório `docs/glb-baseline.txt` é a referência do arquivo original `assets/seven-speed-car.glb`. A inspeção estrutural registrou:

| Propriedade | Baseline |
|---|---:|
| Tamanho | 22.719.012 bytes (22,72 MB / 21,67 MiB) |
| Nós | 30 |
| Malhas | 30 |
| Primitivas | 31 |
| Materiais | 22 |
| Triângulos aproximados | 955.319 |
| Texturas / imagens | 0 / 0 |
| Animações embutidas | 0 |

SHA-256 do original: `09a0d21297c552fc03f5a13821dd66bed3766cf10c51156d06362826be9467a8`.

**Nota de rastreabilidade:** o ambiente de preparação não conseguiu resolver `registry.npmjs.org` (erro DNS `EAI_AGAIN`), então `@gltf-transform/cli` não pôde ser instalado nesta sessão. O baseline foi criado antes de modificar o projeto por leitura dos chunks JSON/BIN do GLB v2 e conferência geométrica independente com Trimesh. O relatório declara essa limitação. Com as dependências instaladas, `npm run glb:inspect` também executa o `gltf-transform inspect` oficial e salva Markdown/CSV.

### Pipeline Draco + KTX2 condicional

```bash
npm install
npm run glb:inspect
npm run glb:compress
npm run glb:validate
```

`scripts/compress-glb.mjs` executa, nessa ordem: `dedup` → `prune` → `draco --method edgebreaker` → validação estrutural → inspeção CSV. O `seven-speed-car.glb` original nunca é sobrescrito. O candidato é gravado como `assets/seven-speed-car.opt.glb`; os relatórios ficam em `docs/glb-compressed.txt` e `docs/glb-compressed.csv`.

O arquivo inspecionado contém **zero imagens e zero texturas**. Por isso o pipeline atual aplica Draco à geometria e pula UASTC/ETC1S/KTX2. Não há redução de textura possível nesse asset, e incluir Basis Universal sem payload KTX2 só aumentaria o código e o custo de runtime. Se um GLB futuro contiver texturas, o script aplica UASTC aos slots de normal/occlusion/metallic-roughness e ETC1S ao estágio restante, copiando `basis_transcoder.js` e `basis_transcoder.wasm` de Three.js para `assets/basis/`. O carregador chama `KTX2Loader.detectSupport(renderer)` somente se `KHR_texture_basisu` estiver declarado.

Para geometria Draco, o pipeline copia os três arquivos do decoder da mesma versão de Three.js para `assets/draco/`. `DRACOLoader` só é carregado quando `KHR_draco_mesh_compression` estiver presente. Os decoders são servidos pelo próprio domínio, sem CDN.

### Validação e critério de aceitação

O script roda `gltf-transform validate`, gera inspect CSV antes/depois e compara cena, nós, malhas e primitivas. Quantidades de materiais podem diminuir apenas quando recursos não utilizados forem removidos por `prune`; não é permitido criar recursos extras nem perder primitivas usadas. O candidato deve ser aberto e comparado visualmente antes da flag de release ser ativada.

### Rollout com fallback

Os dois arquivos coexistem durante o rollout. O padrão continua sendo o original enquanto `optimizedModelEnabled` estiver `false`. Depois de validado, a flag pode apontar para `assets/seven-speed-car.opt.glb`. `?glb=original` força o GLB original sem depender de localStorage ou da flag; `?glb=optimized` testa o candidato e cai automaticamente para o original se ocorrer 404, falha de transferência, assinatura inválida ou erro de parse. O arquivo original deve permanecer publicado durante pelo menos uma versão completa de observação.

### Cache do modelo

Nesta entrega, como o registry npm não respondeu durante a preparação, `assets/seven-speed-car.opt.glb` ainda não foi gerado e a flag permanece desligada. O carro continua sendo carregado do original. Após instalar as dependências e executar o pipeline, compare o candidato e só então ative `optimizedModelEnabled`.

O Service Worker usa cache-first para o GLB com URL versionada (`?v=<APP_VERSION>`), evitando transferir novamente os 22,7 MB a cada visita. Quando a URL versionada muda, o cache solicita a nova versão; se a rede falhar, uma cópia anterior pode ser usada como fallback offline. O cache do shell é renovado pela versão do Service Worker.

## 16. Tracking, segurança de módulos e observabilidade

O `HandLandmarker` e o `requestVideoFrameCallback` já estão integrados. Nesta versão, a inferência ainda roda na main thread; a migração para Worker/OffscreenCanvas permanece pendente porque exige transferência de frames, fallback de compatibilidade e medição de latência em dispositivos reais. A prioridade é não introduzir stutter ou quebrar a câmera atual.

Three.js e MediaPipe são dependências de versões fixadas servidas por CDN. O hash CSP protege o import map, mas não constitui SRI dos módulos carregados dinamicamente. Self-host/bundle dos módulos e verificação dos WASM continuam pendentes; não se deve afirmar que há SRI completo enquanto os arquivos não forem empacotados localmente e verificados.

Não há endpoint de observabilidade nem analytics. Diagnóstico é local e opt-in por `showDevLog()`. Nenhum erro ou frame de câmera é enviado a terceiros pela aplicação. Um coletor remoto só deve ser adicionado mediante consentimento explícito, minimização de dados e documentação de retenção.

## 17. Matriz de suporte e degradação

| Ambiente | Visualização 3D | Câmera/gestos | Comportamento degradado |
|---|---|---|---|
| Chrome / Edge desktop atuais | WebGL2 esperado | HTTPS/localhost e permissão | Recursos completos quando GPU/WASM estão disponíveis |
| Firefox desktop atual | WebGL2 esperado | HTTPS/localhost e permissão | Pode usar delegate CPU se GPU delegate falhar |
| Safari macOS atual | WebGL2 esperado | Permissão de câmera | Desempenho e limites de memória dependem do dispositivo |
| Safari iOS atual | WebGL2 sujeito ao dispositivo | HTTPS e gesto explícito para iniciar | Comparação vira alternância; memória/WebGL podem exigir recarregamento |
| Chrome Android atual | WebGL2 esperado | HTTPS e permissão | Perfil automático reduz resolução/qualidade em hardware modesto |
| Navegador sem WebGL funcional | Não | Não | Fallback de vídeo, quando disponível |

A tabela é uma matriz-alvo de compatibilidade, não uma certificação de versões específicas. O suporte oficial deve ser fechado após testes físicos e E2E por versão de navegador.

## 18. Compartilhamento institucional

`index.html` e `changelog.html` incluem Open Graph e Twitter Cards usando `assets/car-compatibility-poster.jpg`. Para que os previews funcionem em todas as redes, a publicação deve fornecer uma URL absoluta e pública para a imagem; caminhos relativos são aceitos por alguns crawlers, mas a URL absoluta é mais interoperável.

## 19. Estrutura do projeto

```text
seven-speed-viewer/
├── assets/
│   ├── seven-speed-car.glb
│   ├── seven-speed-car.opt.glb (gerado pelo pipeline; ausente até a validação)
│   ├── draco/ (decoders copiados no build Draco)
│   ├── basis/ (transcoders somente para modelos KTX2)
│   ├── seven-speed-logo.png
│   ├── seven-speed-logo-dark.png
│   ├── car-compatibility-loop.mp4
│   ├── car-compatibility-poster.jpg
│   └── favicon.*, site.webmanifest
├── docs/
│   ├── glb-baseline.txt
│   ├── glb-baseline.csv (gerado pelo inspect oficial)
│   ├── glb-compressed.csv (gerado pelo pipeline)
│   └── screenshots/
│       ├── 01-visao-geral-desktop.png
│       ├── 02-visualizador-tela-cheia.png
│       ├── 03-configuracoes-preferencias.png
│       └── 04-inspecao-e-gestos.png
├── security/SECURITY.md
├── scripts/
│   ├── bump-version.mjs
│   ├── compress-glb.mjs
│   ├── glb-metadata.mjs
│   ├── inspect-glb.mjs
│   └── validate-glb.mjs
├── tests/
│   ├── e2e/critical.spec.js
│   ├── unit/glb-fetch.vitest.test.js
│   ├── glb-utils.test.js
│   └── project-invariants.test.js
├── .github/workflows/quality.yml
├── feature-flags.json
├── src/
│   ├── bootstrap.js
│   ├── fallback.js
│   ├── i18n.js
│   ├── legacy-fallback.js
│   ├── main.js
│   ├── preferences-init.js
│   ├── site-preferences.js
│   ├── glb-utils.js
│   ├── feature-flags.js
│   ├── styles.css
│   └── update-register.js
├── CHANGELOG.md
├── LICENSE.txt
├── README.md
├── _headers
├── changelog.html
├── index.html
├── netlify.toml
├── package.json
├── playwright.config.js
├── lighthouserc.json
├── lighthouse-budget.json
├── server.py
├── sw.js
└── vercel.json
```

### Arquivos mais relevantes

| Arquivo | Responsabilidade |
|---|---|
| `index.html` | Estrutura da página, controles, configurações e seções |
| `src/main.js` | Cena Three.js, GLB, câmeras, gestos, renderização e controles |
| `src/i18n.js` | Textos em pt-BR, inglês e espanhol |
| `src/styles.css` | Temas, layout, responsividade e animações |
| `src/bootstrap.js` | Inicialização do módulo e acionamento do fallback |
| `src/fallback.js` | Tela de compatibilidade em vídeo |
| `src/update-register.js` | Registro e verificação de atualização do Service Worker |
| `src/site-preferences.js` | Preferências universais entre páginas e abas |
| `src/glb-utils.js` | Validação binária do GLB e resolução same-origin de URL |
| `scripts/bump-version.mjs` | Atualização centralizada da versão técnica
| `scripts/compress-glb.mjs` | Pipeline Draco e compressão KTX2 condicional
| `docs/glb-baseline.txt` | Inventário original do GLB antes das alterações
| `playwright.config.js` | Chromium E2E com WebGL/SwiftShader
| `lighthouserc.json` / `lighthouse-budget.json` | Auditoria e orçamentos de performance |
| `tests/` | Testes unitários e invariantes do projeto |
| `sw.js` | Cache do shell com revalidação e GLB stale-while-revalidate versionado |
| `server.py` | Servidor HTTP local com cabeçalhos de segurança |
| `changelog.html` / `CHANGELOG.md` | Histórico de versões visual e textual |

---

## 20. Verificação antes de publicar

- [ ] `py server.py` inicia sem erro.
- [ ] `http://localhost:8080` abre a aplicação.
- [ ] A requisição `assets/seven-speed-car.glb` retorna HTTP 200 e `Content-Type: model/gltf-binary` no servidor local.
- [ ] O arquivo GLB continua presente e íntegro.
- [ ] O navegador não apresenta violação de `style-src-elem` em `index.html` ou `changelog.html`.
- [ ] As páginas não referenciam `file:///`.
- [ ] `showDevLog()` e `hideDevLog()` funcionam no console.
- [ ] `npm run test:e2e`, `npm run test:a11y` e `npm run lhci` passam no runner de CI.
- [ ] O GLB otimizado foi validado com `gltf-transform validate` e comparado visualmente antes de ativar a flag.
- [ ] `?glb=original` força o arquivo de contingência e `?glb=optimized` testa o candidato com fallback automático.
- [ ] A câmera solicita permissão somente quando ativada.
- [ ] As duas vistas, plano de corte, isolamento, cinemática e gestos são testados em navegador real.
- [ ] A publicação é feita por HTTPS.

### Validações desta revisão

Foram verificadas sintaxe de JavaScript e Python, estrutura do HTML, ausência de blocos `<style>` e atributos `style=` inline nos documentos principais, referências locais, resposta HTTP do servidor local, tipo MIME do GLB e integridade do arquivo do carro. A validação automatizada não substitui um teste físico de webcam/WebGL em diferentes computadores e celulares.

---

## Créditos

A experiência apresenta a SEVEN SPEED BA e seu projeto de engenharia.  
Tecnologia de visualização 3D e interação gestual desenvolvidas por **Mauro Reis Filho · whynotkazumi**.

**SEVEN SPEED BA — GO BEYOND THE SPEED!**


## Refinamentos finais da versão 1.10.0

A versão pública permanece **1.10.0**. Esta revisão interna não cria uma nova versão de produto. Para distribuir os arquivos alterados sem depender da limpeza manual do cache, o nome do cache do Service Worker foi atualizado para a revisão interna `r2`, e as referências estáticas do HTML usam o identificador `1.10.0-r2`.

### Controles rápidos

- Vistas frontal, lateral e superior com transição de câmera existente.
- Retorno independente ao zoom padrão.
- Alternância da grade do ambiente sem modificar o modelo GLB.
- Cópia local de diagnóstico técnico com versão, conectividade, viewport, DPR, WebGL2 e perfil de desempenho. O diagnóstico não é enviado a nenhum servidor.
- Indicador de progresso de leitura e botão de retorno ao topo.
- Persistência da última vista permanece local; não há links de perspectiva nem parâmetros `?view=`.
- Os comandos de ângulo favorito, restauração de ângulo salvo e compartilhamento/restauração de perspectiva por URL foram removidos.

### Refinamentos de interface e acessibilidade

1. Contorno de foco consistente em controles interativos.
2. Alvos de toque ampliados em telas pequenas.
3. Feedback de pressão nos botões.
4. Estados desabilitados com contraste explícito.
5. Destaque de seleção de texto alinhado à paleta.
6. Scrollbar estável para evitar deslocamento lateral do layout.
7. Scroll padding para navegação por âncoras.
8. Contenção de overscroll em diálogos e página.
9. Altura do visualizador adaptada à viewport dinâmica mobile.
10. Transições suaves nos painéis e no status do modelo.
11. Indicador de modelo carregado com halo sutil.
12. Toasts com acento vermelho discreto.
13. Scrollbar fina no painel de configurações.
14. Respeito reforçado a `prefers-reduced-motion`.
15. Ajustes específicos para touch e telas ultrawide.

O tema escuro recebeu superfícies diferenciadas para painel, campos, controles, métricas, ícones e ferramentas de inspeção. A cor vermelha continua reservada para foco, ações e estados ativos.

### Estado de validação

Os testes Node nativos podem ser executados com `npm run test:node`. Os gates Vitest, Playwright/WebGL, axe-core, Lighthouse e a compressão Draco dependem da instalação das dependências de desenvolvimento. O pipeline está definido em `package.json` e `.github/workflows/quality.yml`; não se deve considerar esses gates aprovados até sua execução em ambiente com registry npm e Chromium disponíveis.

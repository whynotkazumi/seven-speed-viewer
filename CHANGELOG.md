# SEVEN SPEED — Histórico de versões

## v1.10.0 — Pipeline de assets e gates de qualidade

- Baseline estrutural do GLB original salvo em `docs/glb-baseline.txt`, com inventário de cenas, nós, malhas, primitivas, materiais, extensões, contagem de triângulos, imagens e hash SHA-256.
- Pipeline `scripts/compress-glb.mjs`: deduplicação, limpeza, compressão Draco, validação e comparação estrutural; KTX2/Basis é condicionado à existência real de texturas.
- Decoders Draco e Basis preparados para self-host em `assets/draco/` e `assets/basis/`; o loader conecta cada decoder somente quando a extensão correspondente existe.
- Rollout com `seven-speed-car.glb` original preservado, candidato `seven-speed-car.opt.glb`, flag de ativação e fallback automático; `?glb=original` força a versão original.
- Playwright com WebGL/SwiftShader, teste de sinal de cena pronta, protocolo `file:///`, Service Worker offline, rollout fallback e preferências compartilhadas entre páginas.
- axe-core bloqueia violações de acessibilidade de impacto serious/critical; Lighthouse CI recebe thresholds de categoria e budgets de recursos.
- Workflow GitHub Actions unificado para sintaxe, testes Node/Vitest, validação GLB, Playwright, axe-core e Lighthouse.
- README reorganizado com o baseline real e as instruções reprodutíveis de inspeção, compressão, validação e publicação.
- Indicador de zoom, alinhamento rápido frontal/lateral/superior e retorno independente ao zoom padrão.
- Controles para alternar a grade do ambiente e copiar um diagnóstico técnico local, sem incluir dados pessoais.
- Indicador online/offline, resolução da prévia da câmera e persistência local da última vista, sem parâmetros de perspectiva compartilhados.
- Refinamentos de foco, alvos touch, estados desabilitados, leitura de progresso, retorno ao topo, feedback de status, scroll, diálogos e contraste do tema escuro.
- Removidos os controles de ângulo favorito, restauração de ângulo salvo e compartilhamento/restauração de perspectiva por URL.
- A revisão permanece identificada como v1.10.0; o cache do shell usa revisão interna r2 para distribuir os arquivos atualizados sem alterar a versão pública.
- Tracking MediaPipe permanece na main thread conforme solicitado; nenhum Worker de inferência foi introduzido.

## v1.9.0 — Preferências universais e engenharia de publicação

- Preferências universais de tema, idioma e acessibilidade compartilhadas entre visualizador e changelog.
- Diálogo de configurações do changelog ligado às mesmas chaves locais do site.
- Cache stale-while-revalidate para o GLB com URL versionada.
- Validação estrutural do GLB isolada em módulo e coberta por testes Node.
- Workflow básico de qualidade no GitHub Actions.
- Script centralizado de atualização de versão sem reescrever entradas históricas.
- Feature flag same-origin para contingência do tracking.
- CSP endurecida sem `style-src-attr 'unsafe-inline'`.
- Metadados Open Graph e Twitter Cards.
- README atualizado com limitações e roadmap técnico real.

### Dívidas técnicas mantidas explicitamente

- O GLB continua com aproximadamente 22,7 MB; o pipeline Draco foi criado, mas o candidato otimizado ainda não foi gerado nesta sessão por indisponibilidade do registry npm. KTX2 não se aplica ao modelo sem imagens/texturas.
- Inferência MediaPipe permanece na main thread; Worker/OffscreenCanvas ainda requer teste de compatibilidade e latência.
- Dependências Three.js/MediaPipe continuam fixadas por versão em CDN; SRI completo dos módulos dinâmicos/WASM requer self-host ou bundle.
- Naquele release, CI cobria somente testes unitários e verificações estáticas; esta release acrescenta Playwright, axe-core e Lighthouse CI.
- Não existe telemetria remota; diagnóstico segue local e opt-in.


## v1.8.3 — Robustez de publicação e refinamentos de experiência

- Exibição imediata da página de erro própria quando `index.html` é aberto por `file://`; instruções claras para iniciar `py server.py` e usar `http://localhost:8080` ou HTTPS.
- Mensagem de segurança explícita: a página não tenta carregar o GLB nem criar referências para `file:///`.
- Revalidação offline mais consistente: o Service Worker pode localizar a cópia armazenada mesmo quando o navegador requisita uma folha ou módulo com query de versão.
- Persistência da vista também ao concluir animações de centralização e alinhamento, não apenas ao arrastar ou ajustar o zoom.
- Documentação ampliada com quatro pranchas ilustrativas, descrições do pipeline real do GLB, tracking, privacidade, deploy, atualizações e validação.
- Ajuste do `.gitignore` para manter as imagens de documentação em `docs/screenshots/` sob controle de versão.

## v1.8.2 — Carregamento resiliente, atualização contínua e documentação técnica

- Carregamento do GLB por URL HTTP(S) explícita e `fetch()` em streaming, seguido de validação da assinatura binária e interpretação por `GLTFLoader.parse()`. O projeto não tenta criar links `file:///` para o modelo.
- Mensagens específicas para URL local, resposta HTTP incorreta, arquivo inválido, timeout e perda do contexto WebGL.
- Página de erro de protocolo local exibida antes da inicialização dos módulos, com instruções de execução HTTP(S); o navegador não tenta resolver referências `file:///`.
- Timeout de 55 segundos, abortamento de carregamentos superados e uma nova tentativa automática para falhas transitórias de rede/HTTP 5xx.
- Progresso de transferência associado corretamente ao elemento `progressbar` e atualizado conforme os blocos recebidos.
- Service Worker com estratégia network-first, limpeza de caches antigos e verificação ao abrir/retornar à página e em intervalos de 20 minutos.
- Cabeçalhos de revalidação em Vercel, Netlify e servidor local para reduzir a permanência de arquivos antigos.
- Correção do uso de `Request` de navegação no Service Worker, preservando a requisição criada pelo navegador para evitar incompatibilidades entre engines.
- Registros opcionais de desenvolvimento com `showDevLog()` e `hideDevLog()`. A aplicação não executa `console.clear()`.
- Persistência da última rotação e zoom, perfil automático adaptativo pela cadência real de frames, atalhos de teclado e mensagens de erro de câmera classificadas.
- README refeito com arquitetura, pipeline de carregamento, tracking, controles, segurança, publicação, testes e quatro pranchas visuais de documentação.
- Quinze aperfeiçoamentos de qualidade de vida documentados e aplicados: validação de URL/GLB, progressbar acessível, timeout, cancelamento, retry seletivo, recuperação de rede/WebGL, Service Worker e revalidação, build versionado, diagnóstico de console, performance adaptativa, vista persistente, atalhos e mensagens específicas de câmera.
- Validação da estrutura do GLB: glTF Binary 2.0, 30 nós, 30 malhas glTF, 22 materiais, nenhuma animação incorporada e nenhuma referência externa. O arquivo original é mantido.

## v1.7.0 — Estabilidade da comparação e apresentação institucional

- Correção da deformação ao sair da comparação: o viewport volta à proporção integral, atualiza as matrizes de projeção e conduz a câmera suavemente ao enquadramento original.
- Rotação automática aplicada às duas vistas, mantendo o movimento coerente mesmo quando elas estão separadas.
- Arraste, inércia, zoom e seleção de malhas direcionados à vista ativa; no modo sincronizado, os controles movimentam ambas.
- No modo independente em desktop, a posição horizontal da mão na prévia seleciona a vista correspondente para os gestos; duas mãos distribuídas pelas duas metades mantêm a seleção estável.
- Redimensionar a janela recalcula o layout sem reiniciar o estado de comparação nem emitir efeitos sonoros acidentais.
- Ajuste independente de distância e enquadramento para cada câmera conforme sua própria proporção de tela, inclusive no layout mobile.
- Renderização aprimorada com antialiasing e filtragem anisotrópica adaptada ao perfil de desempenho do dispositivo, sem modificar o GLB.
- Tela de carregamento institucional em página inteira, usando a mesma animação de montagem da logo e refletindo o progresso de download do modelo.
- Tela de erro própria para falhas de inicialização ou carregamento do modelo, com explicação e tentativa de recuperação.

## v1.6.0 — Coordenação e ferramentas de visualização

- O painel de preferências de cookies deixou de participar do fluxo do documento. O diálogo de Configurações só é exibido enquanto estiver aberto; o consentimento granular permanece em Configurações → Privacidade.
- Coordenação entre abas com `BroadcastChannel` e `localStorage`: tema, idioma, performance, acessibilidade, sensibilidade dos gestos, áudio e configuração da câmera são sincronizados sem recarregar.
- Exclusão mútua da câmera com Web Locks quando disponível e fallback com lease localStorage/heartbeat. As abas secundárias desabilitam o acionamento e informam quando a câmera está ocupada; `pagehide` transmite a liberação e interrompe as trilhas de mídia.
- Estado de cinemática comunicado entre abas, com heartbeat e expiração automática de estado abandonado.
- Modo de captura no fullscreen somente modelo: preparação limpa por três segundos, ocultação temporária dos overlays e da prévia, vinheta leve e cópia PNG para a área de transferência, com download como alternativa.
- Indicador de orientação X/Y/Z com alinhamento suave da vista. Permanece fora do caminho de arraste, captura, comparação e fullscreen somente modelo.
- Comparação de vistas com duas câmeras e grupos de modelo independentes, controles sincronizados ou separados e seletor de vista em telas mobile. Os gestos são direcionados à vista ativa ou às duas vistas no modo sincronizado.
- Navegação por swipe horizontal entre introdução, visualizador e instruções em dispositivos touch; o gesto é ignorado na área do viewer e nos controles e respeita `prefers-reduced-motion`.
- Correção estrutural do diálogo de configurações para que preferências de privacidade nunca apareçam no rodapé ou no fluxo normal da página.
- Ajuste de recuperação de estado da câmera: heartbeat do fallback também renova a mensagem de estado, e uma mensagem de liberação limpa imediatamente a indicação de câmera ocupada.
- Tracking baseado em `@mediapipe/tasks-vision` 1.2.3: `HandLandmarker` em modo VIDEO, delegate GPU com fallback CPU, importação tardia, `requestVideoFrameCallback`, inferência reduzida por canvas, One Euro Filter, votação temporal/histerese, ordenação por handedness, normalização pela palma e diagnóstico de iluminação/enquadramento.
- O processamento em Worker não foi habilitado nesta versão. A inferência permanece na thread principal, limitada por novos frames e pelo perfil de performance; isso evita exigir `OffscreenCanvas` e transferência de frames em navegadores que não oferecem suporte consistente.

## v1.5.0 — Inspeção e controle refinados

- Remoção dos hotspots, rótulos e identificação visual automática de componentes.
- Seleção de malhas numeradas diretamente no modelo ou pela lista, com isolamento individual e restauração de todas as peças.
- Plano de corte ajustável nos eixos X, Y e Z, aplicado aos materiais em tempo real sem modificar o GLB.
- Ferramentas de corte e isolamento independentes, compatíveis com rotação, zoom e cinemática.
- Aviso de saída da tela cheia acionável por mouse, toque e teclado.
- Dicas visuais do viewport ocultadas durante o estado de cursor inativo em tela cheia.
- Remoção de estilos e atalhos residuais de preferências de cookies no rodapé; o gerenciamento permanece dentro das configurações de privacidade.

## v1.4.0 — Inspeção técnica e perfis de desempenho

- Perfis de performance Muito Baixo, Baixo, Padrão, Alto e Ultra, além de seleção automática conforme recursos detectáveis do dispositivo.
- Perfis aplicam limites reais de pixel ratio, frequência de renderização, frequência de inferência da câmera e configuração de sombras.
- Opção para ocultar somente a prévia da câmera, mantendo o fluxo de vídeo e o reconhecimento de gestos ativos.
- Botão para recarregar o modelo 3D e restaurar o estado completo de visualização.
- Remoção do atalho de preferências de cookies do rodapé; gerenciamento permanece nas configurações.
- Ajuste da navegação superior e redesenho do controle de configurações.
- Painel de inspeção integrado ao viewer e otimizado para telas menores.
- Mensagem institucional no console e verificação não destrutiva da presença do crédito técnico.
- Histórico de versões redesenhado com a identidade visual da SEVEN SPEED.

## v1.3.0 — Refinamento visual e desempenho

- Redução da altura do palco 3D e autoenquadramento responsivo.
- Painel de configurações com rolagem única e scrollbar fina.
- Câmera otimizada para rastreamento em tempo real com menor uso de CPU e GPU.
- Inércia curta, pausa temporária da rotação automática e duplo toque para recentralizar.
- Sombra de contato leve, iluminação traseira neutra e ambiente de estúdio gerado localmente.
- Névoa discreta no grid, opacidade vinculada ao zoom e vinheta CSS leve.
- Encerramento limpo do servidor local com Ctrl+C.

## v1.2.0 — Cinemática e compatibilidade

- Fallback em vídeo quando o WebGL ou o carregamento do Three.js falham.
- Captura de pontos de observação e reprodução em loop.
- Configuração da câmera, controles mobile e otimizações de visibilidade.

## v1.1.0 — Preferências e segurança

- Temas claro/escuro, português/inglês/espanhol e preferências locais persistentes.
- Recursos opcionais de acessibilidade e consentimento granular.
- Cabeçalhos de segurança e documentação para hospedagem.

## v1.0.0 — Primeira versão Seven Speed

- Visualizador 3D dedicado ao modelo GLB do carro da SEVEN SPEED.
- Controles por mouse, toque e gestos das mãos.
- Identidade visual da equipe, links institucionais e créditos de desenvolvimento.

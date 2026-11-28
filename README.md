# SEVEN SPEED — Visualizador 3D

**Versão 1.7.0**

Experiência web para explorar o modelo 3D do carro da SEVEN SPEED BA. Mantém o visualizador Three.js e o rastreamento de até duas mãos por MediaPipe, com suporte a mouse, toque, teclado e controles remotos com setas.

## Executar localmente

É necessário Python 3.8 ou superior, sem dependências adicionais. Na pasta do projeto:

```powershell
py server.py
```

Acesse `http://localhost:8080`. O servidor local inclui cabeçalhos básicos de segurança. O acesso à câmera é autorizado pelo navegador em `localhost`; em produção, publique somente em HTTPS.

O Three.js e o MediaPipe são carregados via CDN. O navegador precisa de conexão com a internet para carregar essas bibliotecas.

## Recursos

- **Comparação de vistas corrigida:** ao sair do modo dividido, a câmera restaura a proporção integral do viewport e retorna suavemente ao enquadramento original. Cada câmera calcula seu próprio frustum e distância, inclusive no modo mobile.
- **Controles completos nas duas vistas:** rotação automática, gestos, zoom, arraste com inércia e seleção de malhas funcionam tanto em comparação sincronizada quanto separada. No modo separado, os comandos atuam sobre a vista ativa; em desktop, a posição horizontal da mão na prévia escolhe a metade correspondente. Duas mãos distribuídas pelas duas metades mantêm a seleção estável. No modo sincronizado, os comandos afetam ambas.
- **Qualidade visual:** antialiasing e filtragem anisotrópica configurada segundo o perfil de performance. O GLB e seus materiais originais permanecem inalterados.
- **Carregamento institucional:** tela de entrada em página inteira que reutiliza a animação de montagem da logo e acompanha o progresso do download do modelo.
- **Recuperação de falhas:** tela de erro própria, com identidade SEVEN SPEED e opção de tentar carregar novamente.

- **Coordenação entre abas:** `BroadcastChannel` e `localStorage` sincronizam tema, idioma, acessibilidade, performance, sensibilidade dos gestos, áudio e preferências da câmera. A câmera é exclusiva entre abas da mesma origem; outra aba informa quando o dispositivo está em uso. Estados da câmera e da cinemática expiram se uma aba for encerrada inesperadamente.
- **Captura limpa:** disponível no fullscreen somente modelo. Remove temporariamente os elementos da interface, prepara o enquadramento por três segundos e copia o PNG quando a Clipboard API estiver autorizada; se não estiver, baixa o arquivo.
- **Gizmo de orientação:** indicador X/Y/Z com alinhamento suave da vista.
- **Comparação de vistas:** duas vistas 3D independentes no desktop, com sincronização opcional. Em telas touch, uma vista por vez ocupa o viewport e o controle alterna entre A e B. Gestos afetam a vista ativa quando as câmeras estão separadas ou ambas quando sincronizadas.
- **Navegação mobile por swipe:** deslize horizontalmente nas áreas de conteúdo para alternar entre introdução, visualizador e instruções. O gesto não é capturado dentro do viewer ou de seus controles e respeita redução de movimento.

- **Dois modos de tela cheia:** visualizador completo com barras de controles ou somente a área 3D, sem sobreposições.
- **Tema:** claro, escuro ou automático conforme a preferência do dispositivo. A escolha é persistida localmente.
- **Idioma:** português do Brasil (padrão), inglês e espanhol. O modo automático respeita o idioma do dispositivo e usa pt-BR como fallback.
- **Acessibilidade opcional:** texto ampliado, contraste reforçado, redução de movimento e controles de teclado.
- **Preferências de privacidade:** consentimento granular para cookies essenciais, analytics e marketing. Essenciais são obrigatórios; analytics e marketing começam desativados. Não há fornecedor de analytics ou marketing ativo nesta versão.
- **Compatibilidade responsiva:** layouts para desktop, tablet, celulares, telas amplas e Smart TVs. Em televisores, use as setas do controle remoto quando a área 3D estiver focada.
- **Logo adaptativa:** variação escura e clara para contraste adequado nos dois temas.

## Interação com o modelo

- Arraste com mouse ou dedo para rotacionar.
- Roda do mouse ou pinça touchscreen para aproximar/afastar.
- Palma aberta: controla rotação e aproximação por uma mão.
- Duas mãos: controla zoom, orientação e rotação combinada.
- Polegar: recentraliza.
- Punho fechado: alterna a rotação automática.
- V de paz: aproxima pontualmente.
- Pinça: aproxima gradualmente.
- Teclado/controle remoto: setas giram, `+`/`-` alteram o zoom, `0` recentraliza e `Espaço` alterna rotação automática.

A câmera só é ativada após uma ação explícita do visitante. O vídeo e os landmarks são processados no próprio navegador e não são enviados a um servidor por esta aplicação.

## Rastreamento das mãos

O rastreamento utiliza `@mediapipe/tasks-vision` 1.2.3 e `HandLandmarker` no modo `VIDEO`. O módulo é importado somente quando a câmera é ativada; o delegate GPU é tentado primeiro e o CPU é utilizado caso a inicialização GPU falhe. `requestVideoFrameCallback` evita inferências repetidas do mesmo quadro quando disponível. O vídeo é reduzido em um canvas independente antes da inferência, mantendo a resolução original apenas para a prévia.

Os landmarks são suavizados por One Euro Filter; os gestos passam por votação temporal e limiar de transição; a ordenação usa a handedness fornecida pelo modelo. Os limiares geométricos são normalizados pela dimensão da palma e permitem sensibilidade baixa, normal ou alta. A aplicação também verifica luminosidade, mão parcialmente fora do enquadramento e distância da câmera.

A inferência ainda roda na thread principal. O processamento em Web Worker não foi ativado nesta versão porque exigiria transferência de frames/`OffscreenCanvas` e uma segunda rota de compatibilidade, o que aumentaria o risco de indisponibilidade em dispositivos e navegadores antigos. O custo é reduzido por processamento apenas em novos frames, downscale e cadência adaptativa.

## Segurança e privacidade

Os cabeçalhos HTTP estão configurados em `server.py`, `_headers`, `netlify.toml` e `vercel.json`. A CSP permite apenas os recursos locais e a CDN fixada utilizada pelo projeto. Preferências são validadas por listas permitidas. O registro de consentimento é cifrado com AES-GCM quando Web Crypto e IndexedDB estão disponíveis; essa proteção local não substitui a segurança de um backend.

Esta aplicação é estática e não possui API, autenticação, formulário, banco de dados ou consultas SQL. Por isso, proteção anti-bot de servidor, cookies de sessão HttpOnly, queries parametrizadas e criptografia de dados pessoais no backend não são aplicáveis até que esses componentes existam. As orientações para uma futura camada de servidor estão em [`security/SECURITY.md`](./security/SECURITY.md).

## Estrutura

```text
seven-speed-viewer/
├── assets/
│   ├── seven-speed-car.glb
│   ├── seven-speed-logo.png
│   ├── seven-speed-logo-dark.png
│   ├── favicon.*
│   └── site.webmanifest
├── src/
│   ├── i18n.js
│   ├── main.js
│   ├── preferences-init.js
│   └── styles.css
├── security/SECURITY.md
├── server.py
├── _headers
├── netlify.toml
├── vercel.json
└── index.html
```

## Créditos

A SEVEN SPEED BA é a equipe em destaque nesta experiência. Desenvolvimento da tecnologia de visualização 3D e interação gestual: **Mauro Reis Filho (whynotkazumi)**.


## Versão 1.6.0

### Coordenação, captura e visualização
- Sincronização entre abas usando `BroadcastChannel` com fallback por `localStorage` para preferências de aparência, idioma, acessibilidade, performance, áudio, sensibilidade e câmera.
- Exclusão mútua do dispositivo de câmera via Web Locks ou lease localStorage com heartbeat. A aba ocupada apresenta o estado “CÂMERA EM USO EM OUTRA ABA”; o fechamento libera a câmera e o estado da cinemática é comunicado às demais abas.
- Captura PNG no fullscreen somente modelo, após três segundos de limpeza da interface; usa a Clipboard API quando possível e oferece download alternativo.
- Gizmo X/Y/Z e alinhamento suave da vista.
- Comparação com duas câmeras independentes, opção de sincronizar/separar e alternância de vista no mobile, inclusive com direcionamento de gestos.
- Swipe horizontal entre as três seções principais em áreas fora do viewer, com suporte a `prefers-reduced-motion`.
- Fechamento estrutural do painel de privacidade: o diálogo de Configurações não ocupa o fluxo da página quando fechado e suas preferências ficam exclusivamente em Configurações → Privacidade.
- Tracking com Tasks Vision, `requestVideoFrameCallback`, GPU/CPU fallback, downscale, One Euro Filter, votação temporal/histerese, handedness e diagnóstico de iluminação/enquadramento.
- O processamento em Worker continua desabilitado; veja a seção de rastreamento para a justificativa de compatibilidade.

## Versão 1.5.0

### Ferramentas de inspeção e navegação
- Plano de corte em tempo real nos eixos X, Y e Z, com posição ajustável e comando para restaurar a visualização. A operação usa `THREE.Plane` e clipping local nos materiais em runtime; o GLB original não é alterado.
- Isolamento de malhas individuais por seleção direta no modelo ou por uma lista numerada. A interface não atribui nomes de componentes que o arquivo não documenta; é possível restaurar todas as malhas a qualquer momento.
- Remoção dos hotspots, rótulos e identificação visual automática de componentes.
- O aviso `ESC PARA SAIR` no modo somente modelo é acionável por mouse, toque e teclado.
- A dica do viewport é ocultada no modo somente modelo enquanto o cursor permanece inativo.
- O comando para ocultar a prévia da câmera não encerra o vídeo nem interrompe o processamento de gestos.



## Versão 1.4.0 — Perfis de performance e inspeção

- A categoria **Performance** oferece Automática, Muito Baixo, Baixo, Padrão, Alto e Ultra. Os perfis alteram pixel ratio, cadência de renderização, frequência de inferência e sombras; Automática estima o perfil a partir de memória, núcleos e capacidade de textura reportados pelo navegador.
- O painel **Inspecionar** permite ativar plano de corte X/Y/Z e ajustar sua posição, ou selecionar uma malha pela lista/por clique no modelo e isolá-la. **Mostrar todas** restaura as malhas. A seleção usa identificadores genéricos porque os nomes do GLB não descrevem de modo confiável todas as peças.
- A prévia da câmera pode ser ocultada sem parar o elemento de vídeo nem a inferência de gestos.
- **Recarregar modelo** reinicia o carregamento do GLB.
- As preferências de cookies continuam disponíveis em Configurações → Privacidade; o link não aparece mais no rodapé.



## Versão 1.3.0

### Refinamentos de visualização e desempenho
- Palco 3D mais compacto em desktops, com altura adaptada ao espaço disponível e correção de enquadramento para proporções estreitas.
- Configurações com uma única área de rolagem e scrollbar interna de 5 px.
- Câmera com 640×480 como resolução inicial em novos dispositivos, inferência de mãos limitada a aproximadamente 15 quadros por segundo e modelo MediaPipe de complexidade 0. Preferências de resolução já salvas pelo usuário são mantidas.
- Renderização do modelo limitada a aproximadamente 30 FPS enquanto a câmera está ativa, pixel ratio reduzido nesse modo e atualização da sombra somente quando a orientação muda.
- Inércia curta ao arrastar, pausa de dois segundos na rotação automática após interação, duplo toque para recentralizar e cursor/aviso temporários em tela cheia.
- Ambiente de estúdio PMREM gerado em runtime, luz traseira neutra, sombra de contato ShadowMaterial, fog e grid com opacidade vinculada ao zoom.
- Dica de interação com fade, estado de carregamento e status do modelo com transições leves.
- `server.py` agora encerra normalmente quando o servidor é interrompido com Ctrl+C, sem traceback.

## Versão 1.2.0

### Novos recursos
- Ajuste responsivo do canvas a mudanças de dimensão e zoom do navegador, com `ResizeObserver` e atualização do pixel ratio.
- Favicon claro/escuro sincronizado com o tema efetivo do site (automático ou escolhido manualmente).
- Configuração da câmera: seleção de dispositivo, resolução preferida (480p/720p/1080p), espelhamento, tamanho e posição da prévia. A aplicação usa as restrições ideais disponíveis e volta à câmera padrão caso um identificador salvo deixe de existir.
- Carregamento temático: a marca é recomposta em fragmentos e a barra exibe o progresso recebido do GLB.
- Fallback em vídeo H.264, carregado somente quando o módulo Three.js não consegue iniciar, WebGL falha ou o carregamento do módulo excede o limite de espera. O vídeo é derivado do modelo fornecido e serve apenas como apresentação de compatibilidade; o canvas 3D continua sendo o caminho principal.
- Cinemática configurável: registre até 12 ângulos de observação, nomeie-os, remova pontos e reproduza o percurso em loop. Os pontos ficam salvos localmente no navegador.
- Efeitos sonoros curtos e discretos, opcionais e desativados por padrão.
- Interação horizontal com `touch-action: pan-y`, aviso de rotação em dispositivos móveis, cursor de arraste, bloqueio do menu de contexto e transições cúbicas de câmera.
- Pausa automática da renderização e do processamento de gestos quando a aba fica oculta ou o visualizador sai da área visível.
- Estado de erro com botão de nova tentativa e scrollbar/foco de teclado refinados.

### Observação sobre o modelo montado
O GLB entregue contém peças separadas em nós independentes, mas não contém uma animação de montagem, transformações de retorno nem uma referência de encaixe. Uma versão montada não foi inventada a partir de posições aproximadas, pois isso poderia produzir um carro visualmente incorreto. O GLB original foi mantido sem alteração.

### Fallback de compatibilidade
`assets/car-compatibility-loop.mp4` e `assets/car-compatibility-poster.jpg` são solicitados somente no caminho de fallback. O vídeo usa o modelo 3D anexado e é reproduzido em loop, sem substituir a visualização interativa em navegadores compatíveis.

### Preferências locais
- `seven-cinematic-points`: pontos de observação e nomes (JSON validado ao carregar).
- `seven-camera-device`, `seven-camera-resolution`, `seven-camera-mirror`: configuração da câmera.
- `seven-sound-effects`: habilita/desabilita efeitos sonoros.
- As preferências anteriores de tema, idioma e acessibilidade continuam válidas.

Para testar a câmera e o microprocessamento de gestos, use `python server.py` em `localhost` ou publique por HTTPS. A câmera não é solicitada até o usuário ativar o controle correspondente.


## Histórico de versões

Consulte [CHANGELOG.md](./CHANGELOG.md) ou abra [changelog.html](./changelog.html) no navegador.


## Console e créditos

A página mostra a mensagem institucional no console, mas não esconde o JavaScript entregue ao navegador: qualquer visitante pode inspecionar os recursos carregados no DevTools. O crédito técnico é verificado de maneira não destrutiva no carregamento. Não há mecanismo frontend capaz de tornar código impossível de recuperar ou impedir de forma confiável sua modificação por quem controla os arquivos publicados.



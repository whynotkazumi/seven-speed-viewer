# SEVEN SPEED — Histórico de versões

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

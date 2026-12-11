# Guia de trabalho no Cordas

Leia o README antes de mudar o projeto. O produto é um jogo brasileiro de aprendizado de violão real, do aluno que nunca tocou a quem busca fluência e competição. O instalador legado `RendaBot_part3.py` é independente.

## Onde começar

- `cordas/index.html` contém as telas. `cordas/style.css` define a identidade visual responsiva.
- `cordas/app.mjs` conecta as telas, Web Audio, permissões, relógio, animação, pontuação e armazenamento local.
- `cordas/music.mjs` contém afinação padrão, mapa de alturas, detector monofônico, trilhas, validação do formato e adaptação de nível.
- `cordas/transcription.mjs` estima notas de gravações monofônicas em um Worker. A revisão humana ocorre antes de usar o mapa.
- `cordas/mapa-exemplo.json` é o exemplo público do formato de importação.
- `windows/build.ps1` gera `dist/Cordas.exe` com os arquivos web incorporados. O executável abre o navegador em `http://127.0.0.1:47321/`. Mantenha esse endereço estável para preservar o progresso local entre execuções.
- Use `dist/Cordas.exe` como única saída local do empacotamento. Feche o executável antes de recompilar. Limpe os arquivos temporários gerados pelo próprio trabalho após a verificação.

Sirva `cordas/` com o comando do README. Use `node --test cordas/tests/*.test.mjs` para validar afinação, mapas, transcrição e adaptação. Verifique também os módulos com `node --check cordas/app.mjs` e `node --check cordas/music.mjs`. Verifique treino e pausa, afinador, importação, alteração de experiência, persistência e layout estreito em navegador. Verifique a seleção de entrada padrão, troca de dispositivo e erro de permissão. Na entrada de microfone, separe testes com sinal conhecido de validação com instrumento, dispositivo e ambiente reais.

## Evolução

- Conservar a identidade visual própria. Usar conteúdo original, licenciado ou de domínio público e registrar sua origem.
- Tratar cada nota segundo altura e tempo reais. Guardar a fonte e a versão de mapas competitivos. Não vender estimativas de transcrição como tablatura revisada.
- Melhorar primeiro a avaliação em celular, calibração de latência, ataques de notas repetidas e diagnóstico da afinação em salas ruidosas.
- Evoluir cursos para incluir ritmo, formação de acordes completa, coordenação e repertório revisado. O próximo passo para competição é um serviço de contas, catálogo versionado e placar validado.
- Validar a precisão da transcrição monofônica com gravações autorizadas antes de evoluir para arranjos polifônicos. Integrações comerciais exigem APIs suportadas e direitos adequados.
- Atualizar README e este guia sempre que o fluxo ou o escopo mudar. Registrar e publicar as melhorias verificadas no GitHub e acompanhar a execução do GitHub Actions. Manter segredos fora da árvore e preservar trabalho local já existente.

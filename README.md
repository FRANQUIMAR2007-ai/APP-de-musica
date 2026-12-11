# Cordas

Cordas é um jogo web de aprendizado para violão real. O navegador usa o microfone para reconhecer a altura de cada nota, o afinador ajuda a acertar as seis cordas e a pista marca o tempo de tocar. O protótipo anterior, RendaBot, permanece em seu próprio arquivo na raiz.

## Começar

No Windows, gere o executável com `powershell -ExecutionPolicy Bypass -File .\windows\build.ps1` na raiz do projeto. Clique duas vezes em `dist\Cordas.exe` para abrir o jogo no navegador padrão. Mantenha a janela do Cordas aberta enquanto joga e permita o microfone no navegador quando solicitado. O executável inclui os arquivos do jogo e usa o .NET Framework do Windows.

Na raiz do repositório, execute:

```sh
python3 -m http.server 3000 --bind 0.0.0.0 --directory cordas
```

Abra `http://localhost:3000` no computador. Para usar o microfone no celular, sirva os arquivos via HTTPS. Permita o acesso ao microfone do aparelho e use fones quando estiver tocando com uma faixa de acompanhamento. O áudio do microfone é analisado no navegador e não é enviado a um servidor. A demonstração funciona sem acesso ao microfone.

Em **Entrada de áudio**, mantenha **Microfone padrão** ou escolha outra entrada disponível. Clique em **Conectar microfone** e conceda a permissão para o navegador mostrar os dispositivos e seus nomes. Se trocar de entrada durante o treino, use **Continuar** depois que o novo microfone conectar. A escolha vale para a página atual. Se o navegador do celular oferecer só a opção padrão, selecione a entrada nas configurações do aparelho.

Depois de conectar, dedilhe uma corda e confira **Nível do microfone** e **Nota detectada**. Se o medidor não se mover, confira a entrada selecionada e o volume do microfone no sistema. Se o medidor reagir pouco, experimente **Sensibilidade Alta**. No treino, selecione **Janela de acerto → Ampliada** para ter mais margem em torno da linha verde. Em sequências rápidas, o espaçamento entre notas limita essa margem.

1. Abra **Afinador**, escolha uma corda e dedilhe sem pressionar nenhuma casa. Siga a indicação para apertar ou afrouxar a tarraxa até o indicador chegar ao centro. A última leitura fica visível quando a corda para de soar. Toque de novo após cada ajuste.
2. Em **Treino**, escolha sua experiência. Os treinos de cordas soltas começam com postura, numeração e dedilhado. A aula de trocas trabalha a coordenação entre Mi menor e Lá menor. Alunos avançados podem praticar arpejos.
3. Toque quando o número da casa passar pela linha verde. A pista mostra **Acertou**, **Nota errada** ou **Nota perdida** na corda correspondente. O treino também mostra pontos, combo e precisão.
4. O plano sugere reduzir a velocidade abaixo de 70% de precisão e aumentá-la a partir de 90%. Uma aula a 100% de velocidade com pelo menos 90% de precisão libera a próxima sugestão da trilha. O plano também indica a corda mais perdida.
5. Resultados das aulas do catálogo em velocidade normal ficam no ranking local. Demonstrações ficam fora do progresso e do ranking.

## Faixas e tablaturas

Em **Biblioteca**, importe o áudio de uma faixa que você pode usar junto com um mapa JSON. Veja [o exemplo](cordas/mapa-exemplo.json). Cada evento tem `time` em segundos desde o início da faixa, `string` (1 é o Mi agudo, 6 é o Mi grave), `fret` (0 é corda solta), e campos opcionais `chord` e `lyric`. Cada indicação permanece visível até a próxima do mesmo tipo. Os tempos devem ser crescentes, com uma nota por evento. Os arquivos importados ficam na sessão atual. Letras e acordes aparecem conforme o áudio avança, e os acordes conhecidos têm posições por corda.

A melodia de **Ode à alegria**, de Beethoven, é de domínio público. A tablatura, os exercícios, a interface e o ícone foram produzidos para o projeto.

**Brilha, brilha, estrelinha** e **Frère Jacques (Irmão João)** são melodias tradicionais de domínio público com arranjos didáticos para violão. A demonstração toca as notas usando as amostras de violão incorporadas. [Fonte histórica das melodias](https://www.gutenberg.org/ebooks/42711)

No modo **Passo a passo**, o treino espera a nota certa antes de avançar. A pista destaca a corda e indica a casa. A 6ª corda, mais grossa, fica no topo e a 1ª, mais fina, embaixo. Aulas com acordes mantêm o acorde visível enquanto você trabalha as notas. Para praticar com tempo, escolha uma velocidade no controle **Ritmo**. Sessões passo a passo ficam fora do ranking e da progressão por velocidade.

No modo **Cromático**, o afinador identifica a nota mais próxima. No modo **Corda por corda**, o botão **Ouvir corda de referência** reproduz a gravação da corda aberta selecionada, inclusive sem microfone. As seis amostras dedilhadas vêm do [Meta Nylon Guitar](https://github.com/facebookincubator/Meta-open-sound/tree/514c926efecdb3c7812bf00eedf8e5c8d61dd681/systems/instruments/meta-nylon-guitar), sob licença [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Foram convertidas para MP3, normalizadas, ajustadas à afinação padrão e limitadas a três segundos.

O [GitHub Actions](https://github.com/FRANQUIMAR2007-ai/APP-de-musica/actions) roda os testes e publica o executável como artefato da execução no Windows.

## Situação do projeto

- O reconhecimento atual é monofônico. Ele verifica altura e tempo e não distingue duas posições que produzem o mesmo som. Os acordes guiam a posição dos dedos, enquanto o jogo pontua suas notas separadamente.
- O ranking e o perfil usam o armazenamento local do navegador. Conta, competição entre jogadores e ranking online ainda precisam de servidor e validação.
- A sincronização usa áudio local e um mapa. Para gravações de uma nota por vez, envie apenas o áudio para estimar notas e tempos, depois revise o mapa editável. A posição sugerida é a casa mais baixa disponível. Misturas com voz ou outros instrumentos, acordes simultâneos, integração Spotify e catálogo comercial ficam para versões futuras.
- Confira `AGENTS.md` para arquitetura, verificações e próximos marcos.

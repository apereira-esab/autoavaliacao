# Segurança do PIN — PR 1 (17/12/2026)

Correções aprovadas pelo professor a 17/12/2026, a partir da revisão de segurança e privacidade da mesma data, na variante b: sem recuperação por e-mail; o PIN só é reposto pelo professor.

## 1. Objetivo

Fechar os três riscos classificados como altos:

| Risco | Problema na versão anterior | Correção |
|---|---|---|
| Recuperação do PIN | Qualquer pessoa, só com o código de um aluno, apagava o PIN dele e punha um provisório de 4 algarismos. Ensaio real do professor, 17/12: o PIN antigo deixou de funcionar logo após o pedido. | `recuperarPin` sai da API e do código. O PIN é reposto pelo professor, como já se fazia: apagar D e F e usar «Gerar PIN em falta» (ver [guia-professor.md](guia-professor.md)). |
| Limite de tentativas | Contava 5 falhas por código em 10 minutos, sem bloqueio entre pedidos em paralelo e sem limite diário. Um PIN de 4 algarismos podia receber até 720 tentativas por dia. | Cada pedido reserva uma tentativa antes de verificar o PIN, com `LockService`, e devolve-a se o PIN estiver certo. Limites por código: 5 falhas em 10 minutos e 10 falhas em 6 horas. Cada bloqueio fica registado com `console.warn`. «Gerar PIN em falta» desbloqueia o aluno. |
| Cadeia «Lembrar» + e-mail | «Lembrar» vinha marcado. Num computador partilhado, outra pessoa entrava na conta, registava o seu e-mail e passava a receber os PIN de recuperação. | Deixa de haver e-mail e recuperação. «Lembrar» passa a vir desmarcado. Depois de «Sair», o nome do aluno anterior deixa de ficar visível. |

## 2. Alterações

**Code.gs**
- API: `entrar`, `dados`, `guardar`, `guardarFinal`, `alterarPin`. A função `recuperarPin` e o envio de e-mails foram retirados.
- `entrar` deixa de devolver o e-mail mascarado. Devolve `trocarPin` quando o PIN é provisório ou tem menos de 6 algarismos.
- `dados`, `guardar` e `guardarFinal` exigem um PIN definitivo de 6 algarismos (`alunoComPinDefinitivo_`).
- `alterarPin`:
  - aceita só PIN de exatamente 6 algarismos;
  - recusa PIN óbvios (`pinFraco_`): algarismo repetido, sequências, pares ou trios repetidos e uma lista curta de padrões;
  - recusa qualquer e-mail;
  - escreve na folha com bloqueio.
- `gerarPins`: os PIN provisórios passam a ter 6 algarismos (`pinAleatorio_`, a partir de `Utilities.getUuid()`) e os contadores de tentativas do aluno são limpos.
- O texto dos cartões indica PIN de 6 algarismos e «Se te esqueceres do PIN, fala com o professor».
- A estrutura das folhas não muda. A coluna E da folha Alunos deixa de ser lida e escrita pela página dos alunos.

**index.html**
- «Lembrar neste dispositivo» passa a vir desmarcado e o texto diz para não o usar em computadores da escola.
- «Esqueci-me do PIN» é substituído pelo texto «Esqueceste-te do PIN? Fala com o professor.»
- O ecrã de PIN deixa de ter campos de e-mail. Pede 6 algarismos e verifica os PIN óbvios antes de enviar.
- O botão «Alterar PIN ou email» passa a chamar-se «Alterar PIN».
- Regra CSS `[hidden]{display:none!important}`: antes, o nome do aluno continuava visível no ecrã de entrada depois de «Sair».
- O modo de demonstração segue as mesmas regras.

**test/servidor.test.mjs** (novo): testes do Code.gs com serviços Google simulados. Corre com `node --test`, sem dependências.

## 3. Impacto para os alunos

- Ninguém perde a sessão guardada, e os PIN atuais continuam a dar entrada.
- Quem tem um PIN provisório ou um PIN de 4 ou 5 algarismos é levado ao ecrã «Escolhe o teu PIN» na próxima entrada e escolhe um PIN de 6 algarismos. Só tem de o fazer uma vez.
- Quem se esquecer do PIN fala com o professor.
- Quem errar o PIN 5 vezes espera 10 minutos. Quem errar 10 vezes em 6 horas fica bloqueado até o professor repor o PIN.

## 4. Testes e ensaios

| Tipo | Resultado |
|---|---|
| Testes automáticos com serviços Google simulados (`node --test`, Node 22) | 10/10 |
| Ensaio da página em navegador (Chromium, modo de demonstração `#demo`, sem rede) | Confirmados: «Lembrar» desmarcado; sem e-mail nem «Esqueci-me»; PIN de 4 algarismos e PIN óbvios recusados; troca para 6 algarismos; nova entrada com o PIN novo; «Sair» esconde o nome; sem erros na consola. |
| Ensaio real | **OK, confirmado pelo professor a 17/12/2026**, com o registo de teste dele. O registo está abaixo. |

**Registo do ensaio real (17/12/2026, comunicado pelo professor).** O professor não indicou o dispositivo nem o navegador.
- Confirmado:
  - não aparece «Esqueci-me do PIN»;
  - «Lembrar» vem desmarcado;
  - o PIN de 6 algarismos é obrigatório;
  - 5 falhas bloqueiam a entrada durante 10 minutos, e o bloqueio desaparece sozinho;
  - o PIN foi reposto apagando o PIN guardado (colunas D e F) e usando «Gerar PIN em falta».
- **Decisão do professor:** a reposição do PIN fica assim, sem recuperação automática. O procedimento está em [guia-professor.md](guia-professor.md).
- Não reportado neste ensaio:
  - o aviso em Execuções (passo 10);
  - os passos opcionais 12 e 13;
  - o limite de 10 falhas em 6 horas, que só foi verificado com testes simulados;
  - a limpeza da coluna E.

## 5. Publicação

Faça os dois passos seguidos, de preferência fora do horário das aulas.

1. **Cópia de segurança.** Na folha, abra Ficheiro › Fazer uma cópia e guarde-a como cópia privada.
2. **Apps Script.**
   1. Na folha, abra Extensões › Apps Script e depois o ficheiro `Code.gs`.
   2. No GitHub, abra `Code.gs` na branch do PR (botão «Raw»), copie tudo e substitua todo o conteúdo do editor. Guarde.
   3. Abra Implementar › Gerir implementações e selecione a implementação da aplicação web que já existe.
   4. Carregue no lápis (Editar), escolha Versão › **Nova versão**, escreva uma descrição (por exemplo, «Segurança PR 1») e carregue em Implementar.
   - **Resultado esperado:** o endereço /exec fica igual. Não use «Nova implementação», porque essa opção cria um endereço novo.
   - Não deve aparecer nenhum pedido de autorização novo, porque o script deixou de enviar e-mails. Se aparecer, confirme-o.
3. **GitHub Pages.** Integre o PR na main. O GitHub Pages publica o `index.html` sozinho em 1 a 5 minutos.
   - **Resultado esperado:** o separador Actions do repositório mostra «pages build and deployment» a verde.
   - Nos telemóveis, recarregue a página.
4. **Entre os dois passos:**
   - a página antiga com o servidor novo mostra «Pedido inválido.» em «Esqueci-me do PIN» e recusa e-mails;
   - a página nova com o servidor antigo funciona.

## 6. Guião do ensaio real (registo de teste do professor)

Use o seu registo de teste na folha Alunos, por exemplo com o código `T99`. Faça o ensaio numa janela anónima do navegador.

1. Na folha, apague as colunas D e F do registo de teste e escolha TechLab › 2. Gerar PIN em falta. **Esperado:** aparece na coluna D um PIN de 6 algarismos.
2. Abra a página dos alunos. **Esperado:** «Lembrar» está desmarcado; não há «Esqueci-me do PIN»; aparece «Esqueceste-te do PIN? Fala com o professor.».
3. Entre com o código e o PIN provisório. **Esperado:** aparece «Escolhe o teu PIN», sem campos de e-mail.
4. Escreva um PIN de 4 algarismos. **Esperado:** «O PIN deve ter 6 algarismos.».
5. Escreva `123456`. **Esperado:** «Esse PIN é demasiado fácil. Escolhe outro.».
6. Escolha um PIN de 6 algarismos que não seja óbvio. **Esperado:** abre a unidade; na folha, a coluna D fica vazia, a coluna F começa por `h:` e a coluna E não muda.
7. Guarde um registo do dia. **Esperado:** aparece na folha Registos.
8. Carregue em «Sair». **Esperado:** volta ao ecrã de entrada sem o nome do aluno.
9. Entre 5 vezes com um PIN errado. À 6.ª tentativa, entre com o PIN certo. **Esperado:** «Demasiadas tentativas erradas. Espera 10 minutos.».
10. No Apps Script, abra Execuções e procure o `doPost` mais recente. **Esperado (a confirmar):** aparece o aviso «código … bloqueado por tentativas erradas».
11. Na folha, apague D e F do registo de teste e escolha «Gerar PIN em falta». **Esperado:** a entrada com o PIN provisório novo funciona logo, porque o bloqueio é limpo.
12. Opcional: antes de publicar, use a versão antiga para dar ao registo de teste um PIN de 4 algarismos. Depois de publicar, entre com ele. **Esperado:** a página obriga a escolher um PIN de 6 algarismos.
13. Opcional, no telemóvel: entre com «Lembrar» marcado, feche e volte a abrir a página. **Esperado:** entra diretamente. Depois de «Sair», tem de voltar a escrever o PIN.

O limite de 10 falhas em 6 horas só foi verificado com testes simulados. Para o ensaiar a sério, são precisas duas séries de 5 falhas com 10 minutos de intervalo. Depois, desbloqueie o registo com o passo 11.

## 7. Depois de publicar: coluna E (e-mails)

A coluna E da folha Alunos («Email (opcional)») deixa de ser usada.

1. Depois de o ensaio real correr bem, apague **E2 para baixo** e mantenha o cabeçalho.
   - Não mexa nas colunas D e F.
   - O código lê as colunas pela posição, por isso também pode mudar o cabeçalho para «Email (não usado)» sem efeito nenhum.
2. Se tiver guardado os e-mails numa cópia privada, apague-a quando deixar de ser precisa.
3. O histórico de versões da folha (Ficheiro › Histórico de versões) mantém os valores antigos. Só o professor tem acesso, mas convém sabê-lo.
4. Avise os alunos:
   - quem se esquecer do PIN fala com o professor;
   - o PIN passa a ter 6 algarismos;
   - não devem usar «Lembrar» nos computadores da escola.

## 8. Limitações e pendentes

- O PIN continua guardado no navegador quando o aluno marca «Lembrar». A substituição por um token fica para o PR 2.
- Ficam para o PR 2 (riscos médios):
  - o parâmetro `?app=`;
  - a página servida pelo /exec (`doGet`) e as funções do professor que pode chamar;
  - códigos repetidos entre turmas;
  - a troca do PIN guardado no navegador por um token.
- Uma pessoa que saiba o código de um aluno consegue bloqueá-lo durante 10 minutos (5 falhas) ou até o professor repor o PIN (10 falhas em 6 horas). É o preço de limitar as tentativas.
- O PIN definitivo continua guardado como SHA-256 com sal (risco baixo, só o professor tem acesso à folha).
- As probabilidades da revisão são cálculos, não ensaios.

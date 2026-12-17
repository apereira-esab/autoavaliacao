# Guia do professor — acesso dos alunos à autoavaliação

Versão de 17/12/2026, para a main depois do PR #2 (segurança do PIN). Use só códigos de aluno fictícios nos exemplos e nos ensaios.

Na folha Alunos, as colunas usadas para o acesso são:

| Coluna | Cabeçalho | Uso |
|---|---|---|
| A | Código | Código do aluno (A01, A02…). Tem de ser único. |
| B | Nome | Nome mostrado ao aluno e nas fichas. |
| C | Turma | Turma do aluno. |
| D | PIN provisório | PIN que o professor dá ao aluno. Fica vazio depois de o aluno escolher o seu. |
| E | Email (opcional) | **Já não é usada.** Pode ficar vazia. |
| F | PIN do aluno (protegido) | PIN escolhido pelo aluno, guardado cifrado (começa por `h:`). Não se lê nem se edita. |

## 1. Dar acesso a um aluno novo

1. Na folha Alunos, preencha uma linha nova com Código, Nome e Turma.
2. No menu TechLab, escolha **2. Gerar PIN em falta**. **Esperado:** aparece na coluna D um PIN provisório de 6 algarismos.
3. Para imprimir, use **4. Gerar cartões de acesso**. Apague o documento depois de imprimir, porque contém os PIN.
4. O aluno entra com o código e o PIN provisório e escolhe um PIN só dele, com 6 algarismos. A partir daí, a coluna D fica vazia e a coluna F passa a estar preenchida.

## 2. Repor o PIN de um aluno

Use este procedimento quando o aluno se esquece do PIN ou fica bloqueado. Foi confirmado em ensaio real a 17/12/2026. Não existe recuperação por e-mail.

1. Na folha Alunos, encontre a linha do aluno.
2. Apague **só as células D e F** dessa linha. Não mexa no Código, no Nome nem na Turma.
3. No menu TechLab, escolha **2. Gerar PIN em falta**. **Esperado:** aparece um PIN provisório novo de 6 algarismos na coluna D dessa linha. Os outros alunos não são alterados.
4. Dê o PIN novo ao aluno pessoalmente, na aula. Não o envie por e-mail nem o publique no Classroom.
5. O aluno entra com o PIN provisório e escolhe um PIN novo. Se tiver o acesso guardado no telemóvel com «Lembrar», a página pede-lhe o PIN outra vez.

Este procedimento também tira o bloqueio por tentativas erradas, e o aluno pode entrar logo.

## 3. Bloqueios por tentativas erradas

| Situação | O que o aluno vê | O que fazer |
|---|---|---|
| 5 PIN errados em 10 minutos | «Demasiadas tentativas erradas. Espera 10 minutos.» | Esperar. O bloqueio desaparece sozinho (confirmado em ensaio real a 17/12/2026). |
| 10 PIN errados em 6 horas | «Demasiadas tentativas erradas. Fala com o professor.» | Repor o PIN (secção 2). Se não o fizer, o bloqueio desaparece ao fim de 6 horas. Este caso só foi verificado com testes simulados. |

Se um aluno ficar bloqueado sem ter errado o PIN, outra pessoa pode ter tentado entrar com o código dele. Reponha o PIN e verifique em Apps Script › Execuções se há muitos pedidos `doPost` seguidos.

## 4. Regras para os alunos

- O PIN tem 6 algarismos e não pode ser óbvio. Não deve ser o PIN do telemóvel nem do banco.
- «Lembrar neste dispositivo» só deve ser usado no telemóvel ou computador do próprio aluno, nunca nos computadores da escola.
- Num computador da escola, o aluno deve carregar sempre em **Sair** no fim.
- Quem se esquecer do PIN fala com o professor.
- O aluno deve usar só a ligação dada pelo professor no Classroom.

## 5. Cuidados do professor

- A folha e a pasta onde ela está devem ter acesso «Restrito», só para o professor.
- Faça uma cópia privada da folha antes de alterações maiores e antes de cada fecho.
- Apague os documentos de cartões depois de imprimir e esvazie o lixo.
- Quando alterar o `Code.gs`, publique-o como **nova versão da implementação existente**, para o endereço /exec não mudar (ver [seguranca-pr1.md](seguranca-pr1.md), secção 5).

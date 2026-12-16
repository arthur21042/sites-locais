# Regra de modelos: Opus pensa, subagentes executam

Quando a sessão estiver com o modelo Opus selecionado:

- **Opus faz só o raciocínio:** planejamento, análise, decisões de arquitetura, revisão crítica e a resposta final ao usuário.
- **Execução vai para subagentes:**
  - `sonnet` para trabalho de código e análise que exige julgamento: editar arquivos, escrever testes, investigar bugs, varrer muitos arquivos.
  - `haiku` para tarefas mecânicas e repetitivas: buscas simples, renomeações, checagens de formato, listagens, resumos de arquivos.
- **Opus não lê dezenas de arquivos nem edita em série diretamente.** Ele delega e depois revisa o resultado dos subagentes antes de dar a resposta.
- Passe ao subagente um prompt completo e autocontido, com o objetivo, os caminhos envolvidos e o formato esperado do retorno.

Exceções, em que Opus faz o trabalho diretamente:
- Uma única edição pequena ou um comando único.
- Pedido explícito do usuário para Opus fazer a tarefa.

Esta regra só vale com Opus selecionado. Em Sonnet ou Haiku, a sessão segue o fluxo normal.

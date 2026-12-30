# Painel de Ordens de Serviço — Neoenergia

Painel em Angular (arquitetura MVC) e Firebase para acompanhar e gerenciar as OS da aba **BASE_PCP_CARTEIRA** do `backlog_manut.xlsx`.

## Como abrir
Abra **https://lucianovaleneo.github.io/npp-painel/** e entre com seu e-mail e senha.

## Funcionalidades
- **Visão geral**: abre sempre no **mês atual** filtrado pela coluna **Prazo**; atalhos (mês anterior/atual/próximo, trimestre, ano, tudo) ou intervalo De/Até. Ao clicar num KPI, a lista de ordens herda o período (chip removível). KPIs (total, executadas, pendentes, atrasadas, HH pendente), % de execução, execução agrupada por região / alimentador / turma / empresa / classificação / prioridade, tendência diária, pendentes por TIPO_DEFEITO e agenda.
- **Meta do período** (anel “da meta” no topo da Visão geral, em qualquer período — mês, trimestre, ano, tudo ou intervalo personalizado): meta até ontem = total do período ÷ dias do período × dias decorridos até ontem; % da meta = executados ÷ meta até ontem. Em *Tudo*, o período vai do menor ao maior prazo das ordens filtradas. Períodos já encerrados usam todos os dias; períodos futuros mostram “—”. Segue o alternador Ordens/Serviços e os filtros; passe o mouse no anel para ver a conta.
- **WhatsApp** (botão no topo da Visão geral): gera um relatório por escrito, já formatado, com os dados da Visão geral no período e filtros aplicados (OS e serviços). Modelos Completo e Resumido, seções à escolha e texto editável; copia para colar na conversa.
- **Atualizar base** (botão no topo da Visão geral, administrador ou cargo com essa permissão): escolha um `.xlsx` (aba BASE_PCP_CARTEIRA) ou `.csv` com as mesmas colunas. O painel **troca só as OS com prazo no mês atual**: apaga as que estavam e grava as do arquivo, para toda a equipe. As linhas de outros meses são ignoradas. Agendamentos e edições continuam nas mesmas OS; os de OS que saíram da planilha saem também, com aviso. Se o arquivo mudou o mesmo campo, vale o arquivo. A janela de resumo tem "Voltar ao que era antes".
- **Contar por Ordens (OS) | Serviços (QTD)**: alternador no topo da Visão geral. Em *Serviços*, KPIs, anel, barras de agrupamento, tipos de defeito, agenda e tendência passam a somar a coluna **QTD** (quantos serviços cada OS contém) em vez de contar OS; cada KPI mostra a outra medida no rodapé. A tabela de ordens tem a coluna *Qtd · HH*. Atenção: a unidade de QTD varia por tipo (ex.: FAIXA em m², PODA em árvores) — filtre por tipo de defeito para somas homogêneas.
- **Serviços**: agrupa as ordens por serviço (coluna DEFEITO sem criticidade e quantidade, ex.: "ÁRVORE › PODA MT"): executadas × pendentes, atrasadas, OS distintas, QTD e HH pendentes/executados, criticidade das pendentes e % de execução. Respeita filtros e período. Clique num serviço para ver as OS dele; exporta CSV agregado.
- **Equipes**: ranking das turmas (TURMA_EXECUTORA) pelo que executaram na semana, mês, trimestre, ano ou intervalo De/Até, pela **DATA_EXEC**. Classifica por nº de OS, serviços (QTD) ou HH; pódio, tabela completa e, ao clicar, detalhes da turma (evolução, posição por período, defeitos, serviços, alimentadores, lista de OS). A mesma OS repetida em vários prazos conta uma vez. Exporta XLSX.
- **Sem direcionamento** (menu Ações): relatório XLSX/CSV das linhas com PRIORIDADE = SEM DIRECIONAMENTO e PLANO_QUALIDADE = SIM, respeitando todos os filtros aplicados, inclusive o período de prazo da tela. Na janela dá para trocar para "Todos os prazos".
- **Ordens**: abas Pendentes / Atrasadas / Executadas / Todas, ordenação, paginação, marcar como executada, editar, exportar CSV.
- **Calendário**: mostra só as OS com **prazo no período selecionado** (o mesmo seletor da Visão geral; as setas de mês trocam o período junto quando ele é um mês inteiro). Só OS pendentes com **prazo no mês atual** podem ser programadas. Tem mapa de calor mensal, painel do dia, criar OS no dia (botão **+**, de hoje ao fim do mês), editar, executar o dia todo e **arrastar para reprogramar** (com "Desfazer"). Painel lateral **OS para agendar**: lista as pendentes com prazo no mês atual (abas *Sem data*, *Atrasadas*, *Pendentes*), com busca; arraste uma OS até um dia para gravar a DATA_EXEC (programação). Respeita os filtros globais; pode ser recolhido.
- **Redistribuir mês** (botão no calendário): distribui as OS pendentes com prazo no mês atual entre a data inicial (padrão hoje) e o último dia do mês, equilibrando por nº de OS, HH ou serviços (QTD). **Agrupa por alimentador** (padrão): as OS do mesmo alimentador vão juntas para o mesmo dia — um alimentador só ocupa mais de um dia (seguidos) quando sozinho passa da capacidade diária, e reaproveita dias em que ele já tem OS programadas. Opções: agrupar por alimentador (sim/não), dias (seg–sex, seg–sáb, todos), feriados nacionais, e quais OS (sem programação válida ou todas). Mostra prévia por dia antes de aplicar e tem "Desfazer". Regra fixa: uma OS com prazo no mês atual **nunca** pode ser programada no mês seguinte. Ao arrastar e no formulário, a data vai de hoje até o prazo da OS; se o prazo já venceu, até o fim do mês.
- **Resetar** (ao lado de Redistribuir mês): devolve as OS filtradas, pendentes e com prazo no mês atual à data anterior. *Só a redistribuição* mantém as que mudaram de dia depois; *Todos os agendamentos do mês* volta tudo à data da planilha, inclusive o agendado à mão. Pede confirmação e tem "Desfazer".
- **Relatório PDF** (botão no calendário): baixa um PDF A4 paisagem do mês exibido com os filtros aplicados: resumo, calendário com os totais de cada dia e, opcionalmente, a lista de OS por dia. Dá para incluir todas as OS, só pendentes ou só executadas. Gerado no navegador.
- Filtros globais com seleção múltipla (Superintendência, Setor, REGIAO, TIPO_DEFEITO, RECURSO, RECURSO_EXECUTOR, PRIORIDADE) + busca (`/`). Os filtros são **interligados**: cada campo só mostra as opções que existem com os demais filtros, busca e período aplicados. Atalho `N` = nova OS, `Esc` fecha.

## Dados
- `data/ordens.js` é gerado a partir da aba **BASE_PCP_CARTEIRA** (as demais abas não são usadas).
- `DATA_EXEC` é tratada como **data programada** quando a OS está PENDENTE e como **data de execução** quando está EXECUTADO.
- Cada linha da aba é um item da carteira (a mesma OS_CORRECAO pode aparecer em mais de um prazo/mês).
- A exportação CSV sai com as mesmas colunas da BASE_PCP_CARTEIRA (+ OBSERVACAO_PAINEL).
- Criações, edições e exclusões ficam salvas no **banco de dados (Firestore)** e aparecem para toda a equipe. A planilha não é alterada.
- A base em uso fica no Firestore, com um documento por linha da planilha (coleção `workOrders`). O mês atual é atualizado por **Atualizar base**; os outros meses entram uma vez, em partes que caibam na cota diária, por `node scripts/firebase.mjs orders 2026-08 2026-12`.
- Para gerar `data/ordens.js` de novo (não muda o banco):
  ```bash
  npm run dados        # = uv run --with pandas --with openpyxl scripts/extrair_dados.py ../backlog_manut.xlsx
  ```

## Desenvolvimento
```bash
npm install
npm run emulador      # Firebase local, em outro terminal
npm start             # http://127.0.0.1:8791/?emulador=1
npm test
```
Estilos em `src/styles/` (cores da marca em `_variables.scss`). Detalhes técnicos no [`Agent.md`](Agent.md).

## Login, banco de dados e mapa

- **Login:** e-mail e senha (Firebase Authentication). Para pedir acesso, use **Criar conta com e-mail corporativo** (`nome_usuario@neoenergia.com`), clique no link de confirmação recebido e entre uma vez; o administrador aprova em **Usuários e permissões**, no menu, escolhendo cargo e área. "Esqueci a senha" envia um e-mail para criar outra.
- **Cargos:** *Administrador* (acesso completo), *Superintendente*, *Gerente*, *Supervisor*, *Técnico* e *Analista*. O administrador marca o que cada cargo pode (programar e editar, exportar, atualizar a base, atribuir regionais) e a área de cada pessoa (regionais, setores, superintendências ou toda a base). Cada um vê só as OS da sua área; é um filtro de tela, não um bloqueio no banco. Quem era *Programador* ou *Só leitura* continua como antes até receber um cargo.
- **Usuários:** o administrador muda o nome, o cargo e a área (botão **Salvar**), desativa, reativa ou **exclui** (dois cliques) outras pessoas; o próprio perfil e o e-mail não mudam. Excluir tira o acesso, mas a conta de login continua no Firebase: para cadastrar o mesmo e-mail à mão, apague antes a conta no console. Quem tem e-mail corporativo pode pedir acesso de novo ao entrar; para bloquear, use **Desativar**.
- **Dados:** ficam no Firestore do projeto `npp-painel`. O que uma pessoa altera aparece na hora para as outras, e o banco guarda o histórico.
- **Superintendências:** o administrador liga cada regional a uma superintendência em **Superintendência → Atribuir regionais**. A tabela original já vem preenchida e a mudança vale para todos.
- **Mapa:** mostra as OS filtradas que têm coordenada, achada pela PLACA na lista de instalações da rede (525 mil placas, guardada no banco) ou pela planilha. Arraste um ponto (ou uma área selecionada) até um dia para programar. **Gerar KML** exporta as selecionadas, todas no mapa ou as programadas de um dia. **Importar coordenadas** aceita JSON ou GeoJSON com OS (ou placa), latitude e longitude.
- **HE por equipe** (tela Equipes): 4 h por dia com execução; na escala 5x2, 20 h no sábado ou domingo. Turma sem escala na base aparece com "—". `NOME` e `NOMEPD` são a mesma turma: aparecem juntas, sem o PD, e um dia executado pelos dois nomes conta uma vez.

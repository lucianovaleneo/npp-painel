# Agent.md: Painel de Ordens de Serviço (NPP)

Guia para pessoas e IAs que vão continuar este projeto. Descreve o que existe no código em **25/12/2026**: regras de negócio, dados, design, implementação, decisões e pendências.

- **Leia primeiro:** seções 1 a 4. Elas evitam quase todos os erros possíveis aqui.
- **Uso do painel (visão do usuário):** `README.md`.
- **`AGENTS.md` e `CLAUDE.md`** são só a porta de entrada das ferramentas de IA. Os detalhes ficam apenas aqui, para não haver versões divergentes.
- **Ao mudar uma regra ou criar uma tela, atualize este arquivo e o `README.md`.**

---

## 1. Resumo

Painel web para acompanhar e gerenciar as ordens de serviço (OS) de manutenção da rede elétrica. A única fonte é a aba **`BASE_PCP_CARTEIRA`** da planilha `../backlog_manut.xlsx`.

| Item | Valor |
|---|---|
| Tecnologia | **Angular 22** (standalone, signals, sem zone.js), TypeScript e SCSS, em arquitetura **MVC**. Gráficos, mapa, PDF e XLSX são código próprio |
| Como abre | Site no GitHub Pages, com login. Não abre mais por dois cliques (só o painel antigo, em `legado/`) |
| Endereço | https://lucianovaleneo.github.io/npp-painel/ (único endereço desde 28/12/2026; o npp-painel.web.app foi abandonado) |
| Backend | Firebase: Authentication e Firestore (`firestore.rules`). O Firebase Hosting não é mais usado. Sem servidor próprio e sem Cloud Functions (plano gratuito) |
| Onde ficam as alterações | Firestore. A planilha nunca é alterada |
| Idioma | Português do Brasil: interface, comentários e documentação |
| Dependências | `@angular/*`, `firebase`, `rxjs`; no desenvolvimento, Angular CLI, TypeScript e Vitest |
| Dependência do extrator | [uv](https://docs.astral.sh/uv/), que baixa o Python, o `pandas` e o `openpyxl` ao rodar |
| Controle de versão | Git; repositório **público** `lucianovaleneo/npp-painel` no GitHub, branch `main`. A planilha de origem não é versionada; `data/ordens.js` e `data/coordenadas.js` (dados reais) são, e qualquer pessoa pode baixá-los. Manter público foi decisão do usuário (28/12/2026) |
| Publicação | `npm run publicar` monta o site e envia à branch `gh-pages` (`angular-cli-ghpages`). Não leva `data/`. O GitHub Pages não permite cabeçalhos próprios: não há CSP. O domínio precisa constar em Authentication → Domínios autorizados |
| Pasta do projeto | `painel-os/` neste documento é a raiz do repositório (no clone atual, `npp-painel/`) |

### Regras que não podem ser quebradas

1. **Usar só a aba `BASE_PCP_CARTEIRA`.** A primeira versão usou outro arquivo e foi refeita por isso. Única exceção: latitude/longitude, que vêm do `../instalacoes.json` (pela `PLACA`), da `BASE_EQM` ou de um JSON importado.
2. **OS e serviço são coisas diferentes.** OS = 1 linha da base. Serviços = **soma da coluna `QTD`**.
3. **Só OS pendente com prazo no mês atual pode ser programada**, e nunca para o mês seguinte. O calendário mostra só OS com prazo no período selecionado.
4. **Redistribuir e resetar afetam só as OS filtradas.**
5. **Filtros são de seleção múltipla e interligados** (opções sem OS somem).
6. **A Visão geral sempre abre no mês atual**, pela coluna `PRAZO`.
7. **Login e dados pelo Firebase** (projeto `npp-painel`): Authentication com e-mail e senha, e Firestore. O SDK vem do pacote `firebase`, empacotado no build; nada de script de CDN.
8. **Nenhum dado da base vai para terceiros além do Firebase do projeto.** `data/` nunca vai para o site publicado. O mapa só pede ao OpenStreetMap as imagens da área vista; o texto do WhatsApp vai pela área de transferência, nunca pela URL.
9. **Valor da planilha só entra na tela por interpolação do Angular (`{{ }}`)**, que já escapa. Nada de `innerHTML` nem `bypassSecurityTrust…` com dado da base.
10. **Não editar `data/ordens.js` à mão** (é gerado) e **respeitar as camadas MVC** (seção 6).
11. **"Atualizar base" troca só as OS com prazo no mês atual, sempre.** Apaga as do mês, grava as do arquivo e mantém os agendamentos. Os outros meses só entram por `scripts/firebase.mjs orders <de> <até>`.
12. **Nomes de coleções do Firestore em inglês; cada linha da planilha é um documento** em `workOrders`.

---

## 2. Estado atual e cuidados

### Modo de teste ligado
`data/ordens.js` foi gerado com `npm run dados:teste`. A pedido do usuário, **13.020 linhas `PENDENTE` que já tinham `DATA_EXEC` contam como `EXECUTADO`** e levam em `obs` um texto iniciado por `TESTE:`. A planilha não mudou. **No banco, os documentos ficam como na planilha**: o modo é o campo `modoTeste` de `settings/current`, aplicado ao abrir o painel e válido para todos os meses. A barra lateral mostra "MODO TESTE".

O administrador liga e desliga na janela de Atualizar base. Em `data/ordens.js`, voltar ao original é `npm run dados`. **Não faça isso sem o usuário pedir.**

### Troca do mês e ajustes do usuário
Cada linha tem um id que depende só do conteúdo (`idsDasLinhas`: OS, prazo, defeito, alimentador, placa e chave). Em **Atualizar base**, `migrarAjustes` leva cada agendamento ou edição para a mesma OS: pelo id ou, se a planilha mudou um desses campos, por OS + prazo quando só há uma linha assim. Ajuste de OS que saiu da planilha sai também, e o painel avisa. "Voltar ao que era antes" devolve as OS e os ajustes.

- Se a mesma célula foi mudada no painel e no arquivo, vale o arquivo.
- **Uma OS atrasada, de prazo em mês anterior, não muda de situação pela importação**, pois só o mês atual é trocado. É consequência da regra 11, pedida pelo usuário.
- Gerar `data/ordens.js` de novo não muda o banco. `orders` recusa meses que já estão lá; `--force` regrava com os dados de `data/ordens.js`, que podem ser mais antigos que os da importação diária.

O painel antigo (`legado/`) usa os nomes de coleção anteriores: com as regras novas, o "Levar ao banco" dele **não funciona mais**. Não apague a pasta sem o usuário confirmar.

### Problema conhecido
`HOJE` (`util/datas.ts`) é calculado ao abrir. Uma aba aberta após a meia-noite fica com a data antiga até recarregar.

### Armadilhas já encontradas
- Os controllers `providedIn: 'root'` nascem **depois do login**, quando a primeira navegação já terminou. Quem depende da rota precisa começar em `router.url`.
- Trocar de página da lista volta ao topo; ordenar ou paginar mantém o período herdado.
- Arrasto do navegador: aceite no `dragenter` e no `dragover`, senão um arrasto rápido se perde.

### Ideias oferecidas e não aprovadas
Não implemente sem pedido: campo separado de "Data programada"; mostrar cada OS executada uma única vez no calendário/PDF; atualização automática à meia-noite; trocar o título da aba do navegador ("· Neoenergia"); nunca dividir um alimentador entre dias.

---

## 3. Dados

### Fluxo
```
backlog_manut.xlsx ──(scripts/extrair_dados.py)──► data/ordens.js ──(firebase.mjs orders <de> <até>)──► Firestore, alguns meses por dia
arquivo .xlsx/.csv ──(services/arquivos/leitor-planilha.ts, "Atualizar base")──► Firestore, só o mês atual
instalacoes.json ──(firebase.mjs installations)──► installations + coordinates ──► Firestore
Firestore ──(login)──► BancoService ──► OrdensService.lista (signal) ──► controllers ──► views
```

### Formato de `window.OS_DATA`
```js
{ geradoEm, fonte, aba, teste, total, campos: [...], dic: [strings], cols: { campo: [índices] } }
// valor da linha i no campo f:
dic[cols[f][i]]
```
Todos os valores são **strings**; vazio é `''`. Datas são `AAAA-MM-DD`, então podem ser comparadas como texto.

### Coluna da planilha → campo do painel

| Planilha | Campo | Planilha | Campo |
|---|---|---|---|
| OS_CORRECAO | `os` | STATUS | `status` |
| CLASSIFICACAO | `classificacao` | STATUS_CLICK | `sclick` |
| RECURSO_EXECUTOR | `executor` | VALID_EXEC_CLICK | `vclick` |
| REGIAO | `regiao` | CONTABILIZA_PM | `contabpm` |
| ALIMENTADOR | `alim` | EMPRESA | `empresa` |
| CH_DIRECIONADORA | `chave` | NOME_PLANO | `plano` |
| PLACA | `placa` | TURMA_EXECUTORA | `turma` |
| PRIORIDADE | `prioridade` | UCS | `ucs` |
| DEFEITO | `desc` | CLASE_UCS (grafia da planilha) | `classeucs` |
| QTD | `qtd` | RECURSO_REAL | `recreal` |
| ICD | `icd` | PLANO_QUALIDADE | `planoqual` |
| ICD_FORMAL | `icdf` | ESCALA | `escala` |
| POT_DESLIGAMENTO | `potdeslig` | HH_ASSOC | `hh` |
| RECURSO | `recurso` | PRAZO | `prazo` |
| TIPO_DEFEITO | `tipo` | DATA_EXEC | `prog` e `exec` |

- `prog` recebe sempre a `DATA_EXEC`; `exec` só é preenchido quando o status é `EXECUTADO`.
- `obs` só existe no painel (exportado como `OBSERVACAO_PAINEL`).
- Calculados em `derivar()` (`models/base.model.ts`): `serv` (DEFEITO sem criticidade e quantidade) e `crit` (ALTA/MÉDIA/BAIXA). Ex.: `ÁRVORE > PODA MT > ALTO(A) = 3` → serviço `ÁRVORE > PODA MT`, criticidade `ALTA`.
- **O mapeamento e a limpeza existem em dois lugares:** `scripts/extrair_dados.py` e `src/app/services/arquivos/leitor-planilha.ts`. Mudou um, mude o outro.

### Retrato da planilha (com o modo de teste ligado)

Planilha recebida em 26/12/2026, a primeira com as 14 regionais (a anterior, com 4, está em `../backlog_manut_2026-12-21.xlsx`). Linhas por ano do prazo: 2024 = 6.327, 2025 = 34.141, 2026 = 37.711, jan/2027 = 2.596. O banco aceita 20 mil gravações por dia, então a carga é feita em partes, de no máximo 15 mil linhas nos dias em que também houver importação. Enquanto faltar algum mês, os totais do painel são menores que os da tabela.

| Medida | Valor |
|---|---|
| Linhas | 80.775 |
| OS distintas | 59.409 |
| Executadas / pendentes | 62.284 / 18.491 |
| Pendentes sem data | 18.491 (todas) |
| Prazos | 30/09/2024 a 31/01/2027 |
| Regiões | as 14 da tabela de regionais |
| Tipos de defeito | PODA, ESTRUTURAL, FAIXA, CHECK ELO, EXTRAS, OUTROS, CADASTRO |
| Executores | EPS, PROPRIO, PRONTIDAO |

### Particularidades
- **A mesma OS aparece em várias linhas**, uma por prazo mensal. Por isso, linhas ≠ OS distintas.
- **`DATA_EXEC` em linha pendente** é, na prática, a data em que a OS foi executada depois, vista na linha do prazo antigo. Foi o que motivou o modo de teste.
- **`QTD` não tem unidade única:** FAIXA é em m², PODA em árvores. Somar tipos diferentes distorce totais e rankings.
- Existem vazios em TIPO_DEFEITO, EMPRESA, TURMA_EXECUTORA etc.; os agrupamentos mostram "Não informado".
- **`PLANO_QUALIDADE` vem vazia nas 10 regionais novas** (setores OESTE e CENTRO OESTE): elas nunca aparecem no relatório Sem direcionamento até a coluna ser preenchida.

---

## 4. Regras de negócio

### Situação da OS
| Situação | Regra | Função |
|---|---|---|
| Executada | `status === 'EXECUTADO'` | `executada` |
| Atrasada | não executada e `prazo < hoje` | `atrasada` |
| Pendente | as demais | `situacao` → `exec` / `late` / `pend` |

"Atrasada" é um tipo de pendente: os totais de pendentes **incluem** as atrasadas. No calendário e no PDF, porém, as duas são contadas separadas.

**Dia no calendário** (`diaDe`): executada → `exec` (ou `prog` na falta); pendente → `prog`.

### Período
- Visão geral, Serviços e Calendário filtram por **`PRAZO`** e compartilham o mesmo período (`PainelController.periodo`). Atalhos: mês anterior, atual, próximo, trimestre, ano, tudo, ou De/Até.
- Equipes filtra por **data de execução** e tem período próprio.
- **Calendário** (`PainelController.doPeriodo` = filtros + período): cada OS aparece no dia de `diaDe`, mas só se o **prazo** estiver no período. Vale também para a gaveta do dia, "Executar todas", PDF, CSV, redistribuir e resetar.
  - Se o período é um mês inteiro, as setas e "Hoje" trocam o período junto; num intervalo maior, só mudam o mês exibido, até sair do intervalo.
  - A faixa do período informa quantas OS estão no mês exibido, em outros meses (ex.: prazo em dezembro, executada em novembro) e sem data.
- Clicar num KPI abre a lista de OS com o período herdado (`listaComPeriodo`, chip removível). Pelo menu lateral, a lista abre sem período.

### OS × Serviços
`Medida` é `'os'` (cada linha vale 1) ou `'serv'` (vale `num(r.qtd)`). `pesoDe(medida)` aplica a medida aos números da Visão geral.

### Meta do período (`calcularMeta`)
```
meta até ontem = total do período ÷ dias do período × dias decorridos até ontem
% da meta      = executados ÷ meta até ontem × 100
```
Exemplo validado pelo usuário, no dia 21 de um mês de 31 dias: `581 ÷ ((946 ÷ 31) × 20) × 100 = 95,2%`.
- Vale para mês, trimestre, ano, tudo e intervalo livre, em dias **corridos**.
- "Tudo" vai do menor ao maior prazo das OS filtradas.
- Período encerrado usa todos os dias; período futuro mostra "—".
- Segue os filtros e a medida OS/Serviços.

### Filtros interligados
Campos: Superintendência, Setor, REGIAO, TIPO_DEFEITO, RECURSO, RECURSO_EXECUTOR, PRIORIDADE, mais a busca de texto.

**Superintendência** e **Setor** não existem na planilha: `derivar()` calcula `superint` e `setor` a partir da REGIAO (comparação sem acento nem maiúsculas). A tabela regional → setor → superintendência fica em `settings/regions`; enquanto ninguém salvar, vale `REGIONAIS_PADRAO` (14 regionais, todas em OESTE SUDOESTE, enviadas pelo usuário em foto). Edita quem tem a permissão `regionais`, em **Superintendência → Atribuir regionais** (janela `regionais`). Regional fora da tabela aparece como `SEM SUPERINTENDÊNCIA` / `SEM SETOR`. A aba `SUPERINTENDENCIA` da planilha traz a mesma tabela, mas o painel não a lê.
- Dentro de um campo vale **OU**; entre campos vale **E**.
- `opcoesDosFiltros()` calcula as opções de cada campo considerando todos os **outros** filtros, a busca e o período (nas telas que o usam).
- Valor já selecionado continua visível mesmo com contagem 0.
- Para um filtro novo: item em `FILTROS`, chave em `ChaveFiltro` e valor inicial em `filtrosVazios()` (`models/filtros.model.ts`). A barra de filtros se monta sozinha.

### Agendamento no calendário
- **Só pendente com prazo no mês atual pode ser programada** (`podeProgramar`), inclusive no painel lateral. As demais são recusadas ao arrastar e, no formulário, ficam com a data programada travada; os outros campos continuam editáveis. Marcar como executada é livre.
- **Uma pendente só pode ir de hoje até o próprio prazo** (`foraDaJanela`); com o prazo já vencido, até o fim do mês. Vale ao arrastar (calendário e mapa) e no formulário. No formulário, só é conferido quando muda a data programada, o prazo ou o status: uma programação antiga não impede editar os outros campos.
- O botão **+** e "Agendar neste dia" só existem de hoje ao fim do mês atual.
- Programações antigas de OS com outro prazo não são apagadas.
- Arrastar uma pendente grava `prog`; arrastar uma executada grava `exec` (`OrdensController.reagendar`).
- O formulário não salva uma OS que outra pessoa excluiu enquanto ele estava aberto.
- "Executada" pelo botão rápido grava como execução a data programada, se já passou, ou hoje.

### CSV exportado
- Texto começado por `=`, `+`, `-` ou `@` sai com um apóstrofo na frente, para o Excel não executar como fórmula; a importação tira o apóstrofo. Número com sinal não muda.
- Linha marcada com `TESTE:` em `OBSERVACAO_PAINEL` volta a ser uma linha comum da planilha ao ser reimportada.

### Redistribuir mês (`planejar`)
1. Entram as OS **filtradas, pendentes e com prazo no mês atual**, dentro do período selecionado. Se o período não inclui o mês atual, os botões ficam desativados.
2. Janela: da data inicial (padrão hoje, nunca antes) ao último dia do mês. Nenhuma passa do próprio prazo; se o prazo já venceu, vai o quanto antes.
3. Padrões: seg–sex, sem feriados nacionais, equilibrar por nº de OS, só OS sem programação válida, agrupar por alimentador.
4. **Agrupamento:** OS do mesmo alimentador e mesmo limite de prazo formam um bloco. Os mais urgentes vêm primeiro; depois, os maiores.
5. Bloco de até **1,25 × a média diária** fica inteiro em um dia: um em que o alimentador já está, se couber, ou o menos carregado.
6. Bloco maior ocupa dias **seguidos**, na sequência menos carregada.
7. OS mantidas entram como carga fixa. Há prévia antes de aplicar e "Desfazer".

Prioridade definida pelo usuário: **manter o alimentador junto vale mais do que dividir por igual.** Não há OS nos dias bloqueados, salvo quando nenhum dia permitido existe antes do prazo.

### Resetar (`planejarReset`)
- **Só a redistribuição:** volta à data anterior; OS movida à mão depois é mantida.
- **Todos os agendamentos do mês:** volta à data da base, inclusive o que foi agendado à mão.
- Usa `ajustes.redist[id] = { de, para }`. Nunca altera executadas.

### Equipes
- `execucoesUnicas`: a mesma **OS + data de execução conta uma vez**. Fica a linha que já veio executada da planilha, antes da linha de teste; depois, a de prazo mais recente.
- Semana de **segunda a domingo**. Abre no período mais recente com execução.
- **`NOME` e `NOMEPD` são a mesma turma** (decisão do usuário, 30/12/2026): `nomeDaTurma` tira o `PD` do fim no ranking, na HE e na Visão geral. A OS mantém o texto da planilha (lista, edição e exportações de OS). Dia executado pelos dois nomes conta uma vez; o nome sem escala usa a do outro.
- Ordena por nº de OS (padrão), QTD ou HH. OS sem `TURMA_EXECUTORA` fica fora, e a tela informa quantas.
- **HE** (`heDe`): regra da coluna `HE (h)` da planilha. Por turma e dia com execução, 4 h; na escala `ADM (5X2)`, sábado e domingo valem 20 h. Na planilha a coluna dá 0 em tudo porque a fórmula aponta para colunas vazias (AI/AJ), então o painel calcula.
  - A escala é da turma (`escalasPorTurma`), não da linha. Turma **sem escala na base mostra "—"** (decisão confirmada pelo usuário em 25/12/2026); a fórmula original daria 4 h por dia também a ela. Feriados não entram na regra.
  - Conferência: 14 a 20/12/2026 = 364 h; dezembro/2026 = 1.096 h; 2026 = 13.068 h.
- No detalhe da turma, os quadros de semana, mês, trimestre e ano partem da última execução dela no período escolhido.

### Mapa
- Usa filtros + período de prazo e o seletor de situação. Mostra quantas OS ficaram sem coordenada.
- **Locais** (`localDe`), nesta ordem: arquivo importado pela tela; `instalacoes.json` pela `PLACA`; `BASE_EQM` pela OS; `BASE_EQM` pela placa (mesmo poste em outra OS), sinalizado como aproximado.
- **`../instalacoes.json`** é fixo: 525.555 placas da rede. Fica na coleção `installations`, em 64 documentos compactados; `parteDaPlaca()` diz em qual cada placa está (a mesma conta existe em `scripts/firebase.mjs`, e um teste confere). O painel **não** baixa tudo: os locais das placas da base em uso já vão prontos em `coordinates/{id}` (`inst`). Placa nova é buscada sob demanda, e "Atualizar base" recalcula.
  - **Registros repetidos da mesma placa com coordenadas diferentes devem ser mantidos** (decisão do usuário, 25/12/2026). Com vários locais, vale o mais perto da coordenada da OS na `BASE_EQM`; sem ela, todos aparecem no mapa e no KML como "a confirmar", e a OS conta uma vez só. O código aceita `PLACA: [[lat, lng], …]`.
  - **Pendente:** o `instalacoes.json` atual traz só um local por placa (346.508 repetidos ficaram de fora, 312.796 com coordenada diferente). Falta receber o arquivo de origem, `Conversor Excel para KML 2026.xlsm`, ou um JSON completo.
- Programar pelo mapa segue a mesma regra do calendário (`podeProgramar`). Arrasta-se um ponto isolado ou a seleção; grupo não selecionado move o mapa.
- KML: localiza cada OS pelo campo `PLACA` dela. A mesma OS em vários prazos vira um ponto só, com o prazo mais recente.
- `lerCoordenadas` aceita lista de objetos, objeto por OS, `{ placas }` e GeoJSON. O importado soma ao que existe e vence em caso de repetição.

### Relatório Sem direcionamento
`PRIORIDADE = SEM DIRECIONAMENTO` **e** `PLANO_QUALIDADE = SIM`. Colunas, nesta ordem: `REGIAO, ALIMENTADOR, CH_DIRECIONADORA, OS_CORRECAO, PRIORIDADE, QTD, TIPO_DEFEITO`. 

Obedece a **todos os filtros aplicados**: todos os campos, a busca, o serviço e o **período de prazo**. O período já vem ligado nas telas que o usam (`usaPeriodo`: Visão geral, Serviços, Calendário e lista de OS com período); nas outras, começa em "Todos os prazos". A janela permite alternar entre os dois e mostra os filtros usados.

Referência na base atual: 1.223 linhas em todos os prazos, 312 em 2026 e 15 em dezembro/2026.

---

## 5. Arquivos

```
NPP/
├── backlog_manut.xlsx            planilha de origem (não alterar)
├── instalacoes.json              locais das placas (fixo, não versionado)
└── painel-os/
    ├── Agent.md                  documentação técnica completa (fonte única)
    ├── AGENTS.md / CLAUDE.md     entrada para IAs; apontam para o Agent.md
    ├── README.md                 documentação de uso
    ├── angular.json, package.json, tsconfig*.json
    ├── firebase.json, .firebaserc, firestore.rules, firestore.indexes.json
    ├── data/                     GERADO; primeira carga do banco e base dos testes
    ├── scripts/                  extrair_dados.py, extrair_coordenadas.py, firebase.mjs (admin, orders, installations, migrate, cleanup)
    ├── legado/                   painel antigo, em HTML/JS puro. Congelado: não é publicado nem recebe mudanças
    ├── dist/                     site montado (NÃO versionado)
    └── src/
        ├── index.html, main.ts, environments/firebase.ts, styles/
        └── app/
            ├── app.ts, app.config.ts, app.routes.ts
            ├── models/           M: dados e regras de negócio. Funções puras, sem Angular
            ├── views/            V: componentes e templates
            │   ├── estrutura/    menu, topo, filtros e período
            │   ├── telas/        visao-geral, lista-ordens, servicos, equipes, calendario, mapa, login
            │   ├── janelas/      as 12 janelas; janelas.ts escolhe qual abrir
            │   └── componentes/  peças comuns: ícone, pipes, moldura de janela, KPIs, mapa em canvas…
            ├── controllers/      C: estado das telas e ações; janelas/ tem um por janela
            ├── services/         Firebase, OS em memória, avisos, janelas; arquivos/ lê e grava XLSX, CSV, KML e PDF
            └── util/             datas e formatação
```

| Regra de negócio | Arquivo em `models/` |
|---|---|
| Situação, campos e colunas da planilha | `ordem.model.ts` |
| Linha da planilha ↔ documento do banco, id de cada OS | `planilha.model.ts` (usado também pelo script) |
| Base em memória, ajustes e religação na troca do mês | `base.model.ts` |
| Período de prazo | `periodo.model.ts` |
| Filtros interligados | `filtros.model.ts` |
| Meta e números da Visão geral | `indicadores.model.ts` |
| Quem pode ser programada, feriados, redistribuir, resetar | `programacao.model.ts` |
| Ranking, HE | `equipes.model.ts` |
| Regionais, setor e superintendência | `regionais.model.ts` |
| Coordenadas | `coordenadas.model.ts` |
| Sem direcionamento, PDF e WhatsApp | `relatorios.model.ts` |
| Diferenças enviadas ao banco | `sincronia.model.ts` |

---

## 6. Como o código funciona

### Camadas (MVC)
- **Model** não importa nada de Angular, Firebase nem DOM. Regra de negócio nova entra aqui, com teste.
- **Controller** guarda o estado em `signal`, calcula com `computed` a partir dos models e chama os services. Não conhece HTML.
- **View** só mostra o que o controller expõe e repassa eventos. Sem conta nem regra no template.
- **Service** fala com o mundo de fora. Só `OrdensService` altera OS; só `BancoService` fala com o Firestore.
- Dependências: view → controller → service → model. Nunca no sentido contrário.

### Estado
Não há "redesenhar": mudou um `signal`, o Angular atualiza o que depende dele (sem zone.js, então mudança fora de `signal` **não aparece na tela**). `Ordem` é imutável: para alterar, `OrdensService.salvar` (uma) ou `alterar` (várias, em uma gravação só). `alterar` devolve a função de desfazer, que vai no `ToastService`.

### Login e banco (`services/banco.service.ts`)
- `SessaoController.iniciar()`: login → `users/{uid}` ativo → `settings/current` → resumos dos meses, coordenadas e ajustes.
- **Coleções** (nomes em inglês; detalhes no comentário de `BancoService`):

| Coleção | Conteúdo |
|---|---|
| `users/{uid}` | nome, e-mail, cargo (`papel`), área e se está ativo |
| `accessRequests/{uid}` | cadastro feito pela própria pessoa, esperando aprovação: nome, e-mail e data |
| `settings/current` | fonte, `modoTeste`, `months` (resumo em uso de cada mês) e `coordinates` |
| `settings/regions` | regional → setor → superintendência |
| `settings/permissions` | permissões de cada cargo |
| `workOrders/{OS_PRAZO_resumo}` | **uma linha da planilha por documento**, com os nomes das colunas, mais `month` e `importedAt` |
| `workOrderSnapshots/{id}/parts/{n}` | as mesmas linhas de um mês em JSON compactado |
| `adjustments/{AAAA-MM_0..7 ou u0..u19}` | agendamentos e edições: `itens.{idDaOS}` = JSON |
| `coordinates/{id}/parts/{n}` | locais das OS, compactados |
| `installations/{00..63}` | `instalacoes.json` compactado, só leitura no painel |
| `history/{auto}` | quem mudou o quê |

- **O painel abre pelos resumos, não por `workOrders`:** ler um documento por OS custaria dezenas de milhares de leituras por abertura, e o plano gratuito dá 50 mil por dia. Os dois são gravados na mesma importação. Por isso, **mudar um documento direto no console do Firebase não aparece no painel**. Os agendamentos também não estão em `workOrders`, e sim em `adjustments`.
- **Cota diária gratuita:** 20 mil gravações, 20 mil exclusões e 50 mil leituras; volta de madrugada. Importar o mês gasta cerca de 3.500 gravações e 3.500 leituras. Os índices de `workOrders` são limitados em `firestore.indexes.json` para economizar espaço.
- **`trocarMes`:** apaga os documentos do mês que não estão no arquivo, regrava os demais por inteiro, cria o resumo novo e só no fim muda `settings/current`. Se falhar antes disso, o painel continua com o mês anterior; importar de novo resolve. Os outros painéis abertos recarregam.
- Ajustes: grava **só as OS que mudaram**. As mudanças dos outros chegam em tempo real (`onSnapshot`) e esperam se houver um arrasto em andamento. Se duas pessoas mudam a mesma OS, vale a última gravação. Sem conexão, o SDK reenvia sozinho enquanto a página estiver aberta.
- **Cargos:** `admin` (tudo, sem restrição), `superintendente`, `gerente`, `supervisor`, `tecnico`, `analista` (`models/usuario.model.ts`). `editor` e `leitura` são os perfis antigos: valem como antes, com a base toda, até o administrador escolher o cargo de cada pessoa (decisão do usuário, 28/12/2026). Não se atribuem a ninguém novo.
- **Permissões por cargo:** `editar`, `exportar`, `importar` (base e coordenadas; inclui `editar`) e `regionais`, marcadas pelo administrador e gravadas em `settings/permissions`. Sem o documento vale `PERMISSOES_PADRAO` (superintendente e gerente exportam; supervisor e analista editam e exportam; técnico só consulta), repetido no `firestore.rules`: **mudou um, mude o outro**. Só o administrador cuida de usuários e permissões. `exportar` só esconde botões: quem consulta já tem os dados.
- **Área:** `users/{uid}.area = {campo: tudo|superint|setor|regiao, valores}`. `OrdensService.lista` entrega só as OS da área; `todas` é a base inteira. **É um filtro de tela, não uma barreira de segurança:** o banco entrega a base toda a qualquer usuário ativo (os resumos são por mês). `importar` e `regionais` valem para a base inteira.
- Quem decide o que se grava é o `firestore.rules`; a tela só esconde e avisa antes. Mudou o cargo, a área ou a permissão de alguém, o painel aberto dessa pessoa recarrega. Criar conta no Authentication não dá acesso: é preciso ter `users/{uid}` ativo, criado por um administrador.
- **Autocadastro:** na tela de login, a pessoa cria a conta com e-mail `@neoenergia.com` (`emailCorporativo`) e confirma pelo link recebido. No primeiro login com o e-mail confirmado nasce o pedido em `accessRequests`. O administrador aprova, escolhendo cargo e área, ou recusa, em **Usuários e permissões** (janela `usuarios`, no menu); é avisado ao entrar no painel. O `firestore.rules` repete a regra do domínio e exige o e-mail confirmado. Recusar apaga só o pedido (a conta continua no Authentication, sem acesso, e pode pedir de novo). O cadastro manual pelo administrador continua, para qualquer domínio. Ninguém muda nem exclui o próprio perfil, para sempre sobrar um administrador. O administrador muda nome, cargo e área, e exclui outras pessoas: **excluir apaga só `users/{uid}`**; a conta continua no Authentication (sem Cloud Functions, só o console apaga), então o cadastro manual do mesmo e-mail falha até lá, e quem é `@neoenergia.com` pode pedir acesso de novo (para bloquear, desativar).
- A chave em `environments/firebase.ts` é pública por natureza. **Nunca** versione chave de conta de serviço.

### Receitas
- **Janela nova:** nome e dados em `services/janela.service.ts`, controller em `controllers/janelas/` (fornecido em `providers` do componente), componente que estende `JanelaBase` em `views/janelas/` e um `@case` em `janelas.ts`. Copie de `sem-direcionamento.ts`, a mais simples. Se o rodapé tiver `@if`, envolva em `<ng-container ngProjectAs="[rodape]">`.
- **Tela nova:** componente em `views/telas/`, controller, rota em `app.routes.ts`, item no menu (`estrutura.ts`), título e, se usar prazo, `COM_PERIODO` em `painel.controller.ts`.
- Os componentes usam `host: { style: 'display: contents' }` quando não podem criar uma caixa a mais no layout.

**Atalhos:** `/` busca, `N` nova OS, `Esc` fecha, `←`/`→` trocam o mês no calendário.

---

## 7. Design

Visual inspirado na Neoenergia: verdes da marca, superfícies claras, cantos arredondados e animações suaves. O nome no menu lateral é **"NPP - Núcleo de Produção e Produtividade"**, no lugar de "Neoenergia", a pedido do usuário.

### Cores (`src/styles/_variables.scss`)

| Uso | Variável | Cor |
|---|---|---|
| Verde principal | `$neo-green` | `#00A443` |
| Executada / botões | `$neo-green-700` | `#00843D` |
| Verdes escuros | `$neo-green-800` / `900` / `950` | `#006B32` / `#004A24` / `#002E17` |
| Lima de apoio | `$neo-lime` / `$neo-lime-300` | `#8DC63F` / `#C3E08E` |
| Fundos verdes claros | `$neo-mint` / `$neo-mint-50` | `#E6F5EC` / `#F3FAF5` |
| Pendente | `$neo-amber` | `#E0A21A` |
| Atrasada / erro | `$neo-red` | `#D7263D` |
| Acentos | `$neo-orange` / `$neo-blue` | `#F39200` / `#2B7BD9` |
| Texto | `$ink-900` a `$ink-100` | `#0F1F17` a `#EDF2EE` |
| Fundo da página | `$bg` | `#F4F7F5` |

**Verde = executada, âmbar = pendente, vermelho = atrasada, em todas as telas.** Sempre com texto ou ícone junto, nunca só a cor. Algumas cores estão repetidas em templates, `mapa-canvas.ts`, `relatorio-pdf.ts` e `gravador.ts`; ao mudar a paleta, procure pelo código hexadecimal em `src/`.

### Tipografia, medidas e movimento
- **Montserrat** (interface) e **JetBrains Mono** (códigos de OS, alimentador e placa, classe `.mono`), do Google Fonts. Sem internet, usa fontes do sistema.
- Texto base 14px; raios 8 / 14 / 20 / 28px; barra lateral 264px (84px recolhida); topo 76px.
- Quebras de tela: 1200, 900 e 640px, com os mixins `up()` e `down()`.
- Animações em `_animations.scss`, com `$ease-out` e `$ease-spring`. `prefers-reduced-motion` é respeitado.

### Arquivos SCSS
| Arquivo | Conteúdo |
|---|---|
| `_variables`, `_mixins`, `_base`, `_animations` | tokens, `card`, `focus-ring`, `truncate`, `scrollbar`, `stagger`, estilos gerais |
| `_layout` | menu lateral, topo, busca, filtros `.ms`, abertura |
| `_components` | `.btn`, `.icon-btn`, `.badge`, `.tag`, `.card`, `.segmented`, `.toast`, `.empty` |
| `_dashboard` | `.hero`, `.ring`, `.kpi`, `.period`, `.group-by`, gráficos |
| `_table` | `.table`, `.pager`, tabela de serviços |
| `_calendar` | calendário e painel lateral de OS |
| `_modal` | janelas, gaveta do dia, formulário, redistribuição, importação, WhatsApp |
| `_teams` | pódio, ranking e detalhe da turma |
| `_mapa` | mapa, calendário lateral e seleção |
| `_login` | login, conta, usuários e permissões, e tela sem edição |

Padrões: nomes BEM (`bloco__parte--variação`), estados com `is-*`, reaproveitar componentes antes de criar. Textos diretos, números em pt-BR (`1.234,5`) e datas `dd/mm/aaaa`. Gráficos são SVG ou HTML/CSS próprios, sem biblioteca.

---

## 8. O que foi implementado

| Tela / função | O que faz |
|---|---|
| **Visão geral** | KPIs, % executado, meta, OS × Serviços, execução por região / alimentador / turma / empresa / classificação / prioridade, agenda, execuções dos últimos 45 dias e pendentes por defeito |
| **Pendentes / Executadas / Todas** | lista com abas (inclui Atrasadas), ordenação, paginação de 50, concluir e editar |
| **Serviços** | agrupa por DEFEITO: executadas × pendentes, OS distintas, QTD, HH e criticidade |
| **Equipes** | pódio, ranking e detalhe da turma, com exportação XLSX |
| **Calendário** | mapa de calor, gaveta do dia, arrastar e soltar, painel "OS para agendar" |
| **Redistribuir mês / Resetar** | ver seção 4 |
| **Mapa** | OS por local, seleção por área, arrastar até o dia, KML e importação de coordenadas |
| **Login e usuários** | autocadastro, aprovação, cargos, permissões, área e senhas |
| **Relatório PDF** | mês exibido, com filtros, calendário e lista de OS opcional |
| **WhatsApp** | texto da Visão geral, completo ou resumido, com seções à escolha e edição |
| **Atualizar base** | importa XLSX/CSV, troca só o mês atual, religa os ajustes e permite voltar ao que era antes |
| **Nova OS / editar / excluir** | formulário com campos obrigatórios `os, regiao, alim, tipo, prazo` e, para pendente com prazo no mês atual, `prog` |
| **Exportar CSV** | acompanha a tela: OS (colunas da planilha), serviços ou ranking |
| **Sem direcionamento** | relatório XLSX/CSV |

### Evolução dos pedidos
1. Painel inicial em HTML/SCSS com calendário, executadas e pendentes.
2. Mês atual por padrão e intervalo pela coluna PRAZO.
3. **Refeito** com a planilha correta e só a aba `BASE_PCP_CARTEIRA`.
4. Filtros múltiplos e interligados; Executor, Recurso e Defeito adicionados.
5. Tela Serviços e, depois, a medida por QTD (OS ≠ serviços).
6. Agrupamento por prioridade e anel de meta, estendido a todos os períodos.
7. Painel lateral do calendário com arrastar e soltar.
8. Modo de teste.
9. Redistribuição do mês, agrupamento por alimentador e reset.
10. Importação de XLSX/CSV pela tela.
11. Nome NPP no menu, PDF do calendário e texto para WhatsApp.
12. Equipes e relatório Sem direcionamento.
13. Calendário limitado ao período de prazo e programação só de OS com prazo no mês atual.
14. Mapa com KML e programação, HE por equipe conforme a escala.
15. Login e banco de dados no Firebase (Authentication e Firestore), projeto `npp-painel`.
16. Filtro por superintendência e tabela de regionais editável pelo administrador.
17. Migração para Angular em MVC, filtro por Setor e coleção com os locais das placas.
18. Coleções em inglês, um documento por linha da planilha e importação que troca só o mês atual.

---

## 9. Comandos

Executar dentro de `painel-os/` (a raiz do repositório):
```bash
npm install            # uma vez
npm start              # painel em http://127.0.0.1:8791 (use com ?emulador=1)
npm test               # testes automáticos (Vitest)
npm run build          # monta dist/
npm run emulador       # Firebase local para testes (projeto demo-npp)
npm run publicar       # monta e publica o site no GitHub Pages (pedir autorização antes)
npm run regras         # publica firestore.rules e índices (idem)
npm run installations  # envia ../instalacoes.json ao banco e liga os locais das OS (idem)
node scripts/firebase.mjs orders 2026-08 2026-12   # envia as OS desses meses (ou de um ano); recusa meses que já estão no banco (idem)
node scripts/firebase.mjs admin email "Nome"   # 1º administrador
npm run coordenadas    # planilha (BASE_EQM) → data/coordenadas.js
npm run dados          # planilha → data/ordens.js, sem modo de teste
npm run dados:teste    # idem, com o modo de teste
```
Os extratores rodam pelo `uv` (já embutido nos comandos `npm run`). Use sempre `uv` para Python, nunca `python3` ou `pip` direto.

`npm run dados`, `dados:teste`, `coordenadas` e `installations` leem arquivos da pasta **acima** do repositório (`../backlog_manut.xlsx` e `../instalacoes.json`), que não são versionados. Em 28/12/2026 eles não estavam na máquina do clone atual; sem eles, esses comandos não funcionam.

---

## 10. Como testar

1. `npm test` e `npm run build`. Os testes usam a base real de `data/ordens.js` com a data fixa em 25/12/2026 e cobrem meta, filtros, ranking, HE, programação, redistribuição, reset, troca de base, coordenadas e arquivos. **Regra nova entra com teste.**
2. **No navegador, sempre no emulador, nunca no projeto real:** `npm run emulador`; depois `EMULADOR=1 SENHA_TESTE=… node scripts/firebase.mjs admin a@teste.com "Teste"`, `EMULADOR=1 node scripts/firebase.mjs orders 2026-08 2026-12` e `EMULADOR=1 npm run installations`; `npm start` e abra `http://127.0.0.1:8791/?emulador=1`. **Sem `?emulador=1`, o painel local usa o banco real.**
3. Mudou `firestore.rules`? Teste cada cargo, inclusive conta sem `users/{uid}` e sem login.
4. Abrir as telas afetadas, também recarregando direto no endereço delas, e ver o console.
5. **Conferir os números com a planilha** em pandas, de forma independente do código. Lembre-se do modo de teste ao comparar.
6. Testar com e sem filtros, em OS e em Serviços, e o "Desfazer".
7. **Nunca limpe `localStorage`/`IndexedDB` de um endereço que o usuário possa usar.**

Valores de referência do ranking (base atual, sem filtros, só OS com turma), conferidos com a planilha:

| Período de execução | Turmas | OS |
|---|---|---|
| 14 a 20/12/2026 | 77 | 735 |
| Dezembro/2026 | 124 | 1.816 |
| 4º trimestre/2026 | 184 | 4.356 |
| 2026 | 335 | 22.402 |

---

## 11. Lista de conferência antes de entregar

- [ ] As regras da seção 1 continuam valendo.
- [ ] Filtros, período e medida são respeitados na função nova.
- [ ] Camadas MVC respeitadas; nada de `innerHTML` com dado da base.
- [ ] Mudança de coluna feita no Python **e** em `leitor-planilha.ts`.
- [ ] Testado no emulador do Firebase.
- [ ] Ajustes já salvos pelo usuário continuam funcionando.
- [ ] `npm test` e `npm run build` passando; console sem erros.
- [ ] Números conferidos com a planilha.
- [ ] `README.md` e `Agent.md` atualizados.

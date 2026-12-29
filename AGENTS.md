# AGENTS.md: Painel de Ordens de Serviço (NPP)

**Antes de alterar qualquer coisa, leia o [`Agent.md`](Agent.md) inteiro.** Ele é a documentação completa: dados, regras de negócio, design, mapa do código, testes e pendências. Este arquivo traz só o essencial.

Painel em **Angular 22 (MVC: `src/app/models`, `views`, `controllers`, mais `services`)**, SCSS e Firebase (login e Firestore, projeto `npp-painel`). `legado/` é o painel antigo, congelado. Os dados vêm da planilha `../backlog_manut.xlsx`. Responda ao usuário e escreva a interface em português do Brasil.

## Regras que não podem ser quebradas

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

## Cuidados

- O **modo de teste está ligado** em `data/ordens.js`. Não rode `npm run dados` sem o usuário pedir.
- Nunca apague `localStorage` ou `IndexedDB` de um endereço que o usuário use: os ajustes dele ficam lá.
- Teste só no emulador (`npm run emulador`, `?emulador=1`), nunca no projeto real. Publicar (`npm run publicar` para o site no GitHub Pages, `npm run regras` para o Firestore) só com autorização do usuário.
- Mudou o mapeamento de colunas? Altere `scripts/extrair_dados.py` **e** `src/app/services/arquivos/leitor-planilha.ts`.
- Regra de negócio vai em `models/`, com teste. Estado de tela é `signal` no controller (não há zone.js). Só `OrdensService` altera OS.
- Não implemente as ideias listadas como não aprovadas no `Agent.md`.

## Comandos (dentro de `painel-os/`)

```bash
npm run emulador   # Firebase local para testes
npm start          # http://127.0.0.1:8791/?emulador=1 (sem o parâmetro, usa o banco real)
npm test           # testes automáticos
npm run build      # confere tipos e monta dist/
```

## Ao terminar

Confira os números com a planilha, veja se o console está sem erros e atualize `Agent.md` e `README.md`. Se mudar uma regra desta página, mude também no `Agent.md`.

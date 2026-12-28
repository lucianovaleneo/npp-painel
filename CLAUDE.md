# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

A documentação completa (arquitetura, regras de negócio, comandos e testes) é importada abaixo. Siga as regras dela em qualquer alteração.

@Agent.md

## Para o Claude

- Responda em português do Brasil.
- Edite as regras no `Agent.md`, não aqui. Se mudar uma das regras principais, atualize também o `AGENTS.md`.
- Ao testar no navegador, use uma porta própria (8791) e nunca limpe o armazenamento de outros endereços.
- A raiz deste repositório é a pasta que o `Agent.md` chama de `painel-os/`.
- Não há lint configurado; `npm run build` é a conferência de tipos.
- Para rodar só parte dos testes (`--include` escolhe o arquivo, `--filter` é uma expressão sobre o nome do teste):

  ```bash
  npx ng test --watch=false --include src/app/models/regras.spec.ts --filter meta
  ```

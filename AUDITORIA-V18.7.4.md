# Auditoria técnica AJC Oficina — V18.7.4 RC
Data: 31/12/2026. Base GitHub: `808d0c484307ad7425dcb9e57d4f123ea4fbf4e3` (main).
**Não publicar este candidato antes de executar o checklist de homologação.**

## Backup e estado
- Backup do código: branch `backup/v18.7.3-2026-12-31`, apontando ao commit acima; produção permanece em main.
- Banco Supabase Oficina Sinop: painel de metadados retornou ACTIVE_HEALTHY, mas três consultas SQL (incluindo list_tables e SELECT simples) expiraram; advisors informaram hibernação; logs de 24h sem linhas. Não foi possível ler ou fazer backup lógico do banco. Nenhuma alteração SQL ou de Edge Functions foi executada.
- As quatro Edge Functions foram lidas; login-username e admin-user têm validações de credenciais/perfil no código. RLS, grants, índices, publicação Realtime, backups, triggers e contagem/consistência dos registros **não verificados**, pois exigem acesso ao banco.
- Antes de atualizar um aparelho antigo, exportar sua situação local ou confirmar que alterações pendentes estão na nuvem. A RC conserva uma cópia local por usuário na chave ajcV1874LegacyBackup, sem envio automático de uma base antiga.

## Achados e tratamento
| Severidade | Evidência no código original | RC |
|---|---|---|
| Crítica | Root index tem 522756 bytes e app V18.7.3 tem 696913 bytes, entradas distintas; PWA Edge Function ajc-oficina carrega pacote app_deploy_assets ajc-oficina-v175-pwa, SW v177 | Entradas GitHub convergem na RC, instalação pelo mesmo domínio. Edge Function antiga segue inalterada; migração de seus usuários somente após backup local e validação. |
| Crítica | syncNow(force) reenviava todos os registros, independentemente de alteração | Fila de alterações explícitas por usuário e guarda otimista por updated_at; conflitos mantêm cópia local |
| Alta | Eventos Realtime ignorados quando updated_by coincide com o usuário da sessão | Eventos do mesmo usuário são reconciliados; reconexão e polling de 5 s |
| Alta | Pull substitui alterações locais ainda não persistidas; exclusão inferida pela ausência em snapshot | Fila persistente e serialização de pull/escrita; exclusão explícita e retorno confirmado |
| Alta | SELECT sem paginação; risco de truncamento por limite PostgREST | Paginação ordenada por tipo e id |
| Alta | Service worker exige apple-touch-icon.png ausente na árvore; remove caches indiscriminadamente | Shell obrigatório; assets opcionais; limpeza limitada a caches AJC |
| Média | CSV por linha não interpreta campo com quebra de linha; aliases por substring podem mapear cabeçalhos incorretamente; data Excel usando fuso local | Parser CSV com aspas e multiline, aliases exatos/colunas de código numeradas, validação de data/hora e serial Excel |
| Média | Exclusão de tratativa por placa podia afetar visitas históricas; importação usa await antes de salvar | Exclusão por vínculo vehicleId; importação persiste antes de notificações |
| Alta (a validar) | Permissões de frontend não comprovam proteção de API; verify_jwt false nas funções; dependência CDN Supabase @2 não fixada | Exige revisão RLS e validação de função/aplicação. Não alterado sem acesso e backup. |

## Testes executados
`TZ=America/Cuiaba node tests/v1874.test.cjs` — 12 cenários aprovados com servidor simulado. Sintaxe dos scripts inline e SW verificada. CSS e módulos originais mantidos. Testes reais de browser, XLSX binário por SheetJS, perfis, PWA instalada, RLS e conectividade Realtime continuam pendentes. A detecção de duplicidade placa/data evita duplicatas já existentes na consulta, mas não garante atomicidade de inclusões concorrentes sem índice/regra de banco.

## Homologação obrigatória
1. Restabelecer acesso SQL do projeto correto. Criar backup lógico seguro (schema, dados, funções, grants, RLS) fora do repositório público e verificar restauração em ambiente de teste. Preservar arquivos locais dos aparelhos. Não exportar conteúdo sensível para GitHub.
2. Conferir contagens por workspace/entity_type, duplicidades de agenda (data/placa), colunas, PK/unique, triggers/updated_at, grants, políticas RLS e publicação supabase_realtime para entities, notifications e profiles; revisar advisors e logs. Confirmar permissões REST GET/POST/PATCH/DELETE com usuários de teste.
3. Criar ambiente isolado com dados fictícios e aplicar o candidato. Testar desktop/celular/tablet com mesma conta e contas distintas, todos os perfis, recepção, etapas, cronômetros, tratativas, serviços, notificações, dashboard, lavagem, apresentação e importação CSV/XLS/XLSX real do NBS.
4. Validar latência, perda/retorno de internet, fechar/reabrir aplicativo, troca simultânea de etapa, conflito explícito, exclusão de somente um veículo, duplicatas e histórico. Confirmar visual responsivo em navegador e PWA iOS/Android. A fila preserva conflitos, mas não há interface de resolução/exportação específica nesta RC; não limpar cache nesses casos.
5. Após aceite, confirmar branch main inalterada e migrar todas as entradas (incluindo Edge PWA antiga) à versão homologada. Fazer deploy coordenado, observar registros, confirmar instalação sem apagar dados locais. Rollback: restaurar branch backup; não restaurar backup de banco sobre alterações novas sem análise.

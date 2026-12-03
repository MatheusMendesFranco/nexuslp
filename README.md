# Nexus — V6: Linha de Frente e Balcão Digital

Site estático da Nexus Soluções Digitais: home, Linha de Frente, Balcão Digital
e layout de privacidade. HTML/CSS/JS puro, fundo Canvas2D compartilhado, demos
locais fictícias, consentimento granular e contato no WhatsApp por origem.

Este checkout contém trabalho local na branch `feat/duas-ofertas-v6`. Nenhum
deploy é necessário para abrir ou testar o código.

## Abrir localmente

O projeto usa HTML, CSS e JavaScript, sem instalação de dependências ou etapa de build.

Na pasta do projeto:

```sh
python -m http.server 8080 --directory dist
```

Abra `http://localhost:8080/`, `/linha-de-frente/`, `/balcao-digital/` e
`/privacidade/`. Os assets e links usam caminhos a partir da raiz `dist/`.

Se o computador não tiver Python, há um servidor opcional sem dependências:

```sh
node tools/serve.cjs 8080
```

Use HTTP para testar; abrir um arquivo com `file://` não resolve os caminhos
absolutos das páginas e assets. O site servido não requer Node, Python ou build.

## Verificar

Com Node instalado, sem `npm install`:

```sh
node --test tests/v6.test.cjs tests/http.test.cjs
git diff --check
```

Os testes verificam HTML/links/ARIA, mensagens do WhatsApp, consentimento,
eventos, demos e execução do motor em DOM/Canvas simulado. O teste HTTP serve
as quatro páginas e todos os assets referenciados. Esses testes não medem
overflow renderizado, Web Vitals ou comportamento de um smartphone físico.

## Publicação

O conteúdo de `dist/` deve ser servido como raiz, incluindo as subpastas das
páginas, `css/`, `js/` e `fonts/`. A publicação é responsabilidade do Diretor,
mediante autorização humana. Este trabalho não faz push ou deploy.

O arquivo `.openai/hosting.json` mantém a configuração e a identidade do Site original no ChatGPT. Ele não é necessário em outras hospedagens.

## Estrutura e manutenção

- `dist/index.html`, `dist/linha-de-frente/index.html` e `dist/balcao-digital/index.html`: copy final com delta LF aplicado, links e marcação das interações.
- `dist/privacidade/index.html`: inserir o fragmento no marcador `<!-- PRIVACIDADE:CONTEUDO -->`; os estilos `.nx-legal` já estão disponíveis.
- `dist/css/variables.css`, `base.css`, `motion.css`: sistema visual existente, preservado.
- `dist/css/v6.css`, `consent.css`: componentes e consentimento.
- `dist/js/interactions.js`: motor e formações narrativas compartilhadas.
- `dist/js/content.js`: textos fictícios das demos.
- `dist/js/experience.js`: seletor de dores, demos e chat simulado.
- `dist/js/whatsapp.js`: mensagens e URLs por origem; os links HTML já funcionam sem JavaScript.
- `dist/js/consent.js`: escolhas e carregamento condicional do Meta Pixel.
- `dist/js/track.js`: eventos com gate de consentimento.
- `dist/fonts/`: fonte Inter local e licença.
- `tests/`, `tools/serve.cjs`: QA sem dependências externas.
- `design/V6.md`: decisões, contrato do motor e limites de validação.

Medição escreve apenas em `window.dataLayer` após autorização; nenhum provedor de
analytics adicional está configurado. O Meta Pixel e `fbq trackCustom` dependem
da escolha de marketing. O rodapé reabre as preferências em todas as páginas.


## V11 — copy, simulador e formulário (rodada 2)

Trabalho na `feat/copy-v11`, PR draft #5. Commit/push nesta branch; o Diretor fará o merge/publicação. Nenhuma conta de produção foi acessada nesta entrega.

- Copy e identidade visual preservadas; M4 aplicado por decisão do titular: selo de estudo de mercado/Meta, ROI do Rei qualificado, YDUQS ano a ano e períodos medidos no verso. Canvas, paleta, fontes e motor de interações permanecem intactos.
- Simulador compartilha cálculo puro entre navegador e Worker. Sliders: leads 1–5.000; ticket 10–50.000 (passo 10); percentuais inteiros. Campos manuais mantêm os limites amplos (até 100.000 leads/R$ 1.000.000, percentuais com casas). O slider aproxima/satura valores manuais sem alterar o valor digitado. Exibição: oportunidades arredondadas, mensal arredondado e anual = mensal exibido × 12; CRM recebe cálculo próprio formatado pt-BR com até duas casas. Simulação só acompanha o contato se utilizada.
- Formulários com POST JSON same-origin, limite 8 KiB, validação, honeypot, mínimo 2,5 s desde o primeiro foco/input e janela de 24 h. Sem JS, WhatsApp disponível e submit desabilitado. Retentativa sem alteração mantém ID; contato/simulação/atribuição alterados geram novo ID. UUID e timeout têm compatibilidade com navegadores sem `randomUUID`/`AbortSignal.timeout`.
- Pixel `Lead` apenas após confirmação dos três registros, uma vez por envio e com marketing consentido. Nenhum dado de contato em Pixel/dataLayer. `fbclid` só com consentimento de marketing. A verificação de correspondência avançada automática no Events Manager continua com o titular (A5).
- Prefixos legados `/linha-de-frente*` e `/balcao-digital*` usam **302** nesta rodada, inclusive no preview. Converter para 301 somente após homologação/decisão do titular. Arquivos históricos permanecem para regressões.

### Configuração pelo titular/Diretor

1. **Nome confirmado: `nexuslp`.** `compatibility_date=2026-11-01`, assets `./dist`, binding `ASSETS`, `run_worker_first=["/api/*"]`; demais caminhos estáticos. `workers_dev=false` e `preview_urls=false` ficam explícitos, mantendo os valores da branch anterior. **Suposição não verificada remotamente:** produção usa domínio próprio e ambos já estão desativados; comparar com o painel antes do deploy e preservar os valores reais se divergirem. Não criamos rota/domínio nem Worker de staging. Staging futuro deve usar configuração separada, Access e credenciais mínimas.
2. **Privacidade:** tabela corrigida com duas células e inventário dos dados; sem marcador jurídico visível. Base legal e prazo específico de retenção continuam pendentes, exclusivamente num comentário HTML. Não inventamos decisões jurídicas. `tests/release-gates.test.cjs` varre todo `dist/` (inclusive comentários) com `assert.doesNotMatch(/\[ADV\]|\[definir/i)` e **falha intencionalmente** até aprovação e retirada dos marcadores. Não confundir aprovação técnica com resolução dessas pendências.
3. Twenty: chave exclusiva com **leitura + criação** de `people`, `notes`, `noteTargets` e campos usados; leitura de pessoas também por filtro/paginação. Sem PATCH/DELETE, sem metadata. Validar em homologação o GET por ID, o filtro de telefone e a criação com ID fornecido. Conferir mesmo e-mail duas vezes, escopo da chave e se as automações excluem origem site de campanhas sem autorização.
4. Cloudflare Access: service token com Service Auth no escopo REST necessário. Runtime secrets: `TWENTY_API_KEY`, `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET`. **Não há variável `TWENTY_URL`**: host fixo `https://twenty.nexusfluxo.com`. Segredos nunca no Git/frontend; `.dev.vars*` e `.wrangler/` ignorados. Nenhuma credencial real foi lida/criada.
   - **Ordem obrigatória (A1):** só cadastrar esses segredos com o Worker de idempotência com fingerprint (commit 8d458b3 ou posterior) já em produção. Notas criadas sem fingerprint recebem 409 em retry. Recuperação excepcional: o cliente reenvia com novo submissionId; se preciso, remover apenas nota/vínculo comprovadamente órfãos daquele submissionId, preservando pessoa e consentimentos.
5. Antirrobô escolhido: **Turnstile**. Titular cria widget e cadastra `TURNSTILE_SECRET` + `TURNSTILE_SITE_KEY` (pública) juntos, com hostnames aprovados. Sem secret fica desligado. Com secret, o servidor exige verificação válida do token/hostname. Front carrega widget só quando habilitado. Falha em buscar configuração usa modo sem widget, mas nunca contorna a exigência do servidor; falha no carregamento de widget habilitado bloqueia envio. Política identifica Cloudflare/Turnstile como operadores e processamento técnico. Widget/WAF não foram ativados aqui.
6. `observability.enabled=true` e `logs.invocation_logs=false`: logs próprios somente `{step,status}`, sem URL, IDs de registros, IP, nomes, contatos, corpo ou exceção bruta. Titular deve criar alerta para falhas de `person_*`, `note_*`, `link_*`, `upstream`/502/503 e homologar o monitoramento. Nenhum alerta de conta foi configurado.
7. Validação futura aprovada pode executar `npx wrangler deploy --dry-run --outdir <pasta-temporaria>`. Não executado/instalado aqui. Homologar também Access, permissões, Turnstile, redirects e consentimento. Não foi feito deploy.

### Idempotência e contrato do CRM

`worker/crm-contract.js` replica o contrato confirmado em `nexus-crm` commit `2264b176df791d40debdd4067f118378ce0ab2f9`, `integrations/whatsapp-sdr/nexus-bot/lib/crm.mjs` (`phoneVariants`, `stableId`) e `config/tenants/nexus-producao.json` (enums de pessoa).

- Pessoa: UUID SHA-256 de `JSON.stringify(['nexus-sdr-h1','person',e164])`, mesma formatação/versão/variante do bot; E.164 inclui `+55`, nono dígito normalizado como no SDR. Telefones BR legados são procurados por sufixo de oito dígitos, confirmados no cliente e reutilizados; lookup incompleto falha sem criar duplicata. Limite de três páginas/50 resultados por página.
- Nova pessoa: `consentimentoEmail` e `consentimentoWhatsapp` = `DESCONHECIDO`, ambos confirmados nos enums do schema. Pessoa existente é reutilizada **sem alterar** nome, e-mail, telefone ou consentimentos, incluindo `OPT_OUT`; dados corrigidos deste envio ficam na nota. Não há opt-in implícito.
- Nota e vínculo: UUID SHA-256 com sal `nexus-lp-v11`, tipo (`note`/`target`) e `submissionId`. GET antes de POST com ID explícito. Conflito/resposta perdida é reconciliado por GET; outra instância retoma os mesmos registros. UTMs em código inline, sem link automático; números formatados no servidor.
- Cache por isolado guarda apenas fingerprint SHA-256 e IDs/estado por até dez minutos, 500 envios; rate limit por isolado, 2.000 IPs, oito pedidos/minuto, best effort. Os IDs determinísticos continuam válidos fora do cache. Não existe transação distribuída: pode haver registro parcial até a retentativa, sem compensação destrutiva. IDs estáveis não substituem controle global de abuso. E-mail com restrição única e contatos legados ambíguos precisam de homologação real.

### Validação local

`node --test --test-concurrency=1 tests/*.test.cjs` executa suíte serial com CRM mockado, incluindo a trava jurídica propositalmente vermelha. Para conferir só as regressões operacionais: `Get-ChildItem tests/*.test.cjs | Where-Object Name -ne 'release-gates.test.cjs' | ForEach-Object FullName` e passar esses arquivos a `node --test --test-concurrency=1`. Não remover/ignorar a trava no processo de publicação.

`node tools/serve.cjs 8080`: preview local, configuração sem Turnstile e POST recusado sem mock. `tools/v11-browser.mjs` usa Playwright/axe já instalados, via `NEXUS_QA_PACKAGE`, URL localhost `NEXUS_QA_URL` e artefatos `NEXUS_QA_OUTPUT`. Um Chromium por vez, fechado em finally; rede externa bloqueada, API mockada, screenshots e fluxos funcionais/a11y. Não valida contas reais.

Referências: [configuração Wrangler](https://developers.cloudflare.com/workers/wrangler/configuration/), [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/), [assets](https://developers.cloudflare.com/workers/static-assets/binding/) e [redirects](https://developers.cloudflare.com/workers/static-assets/redirects/). Consulta apenas a documentação pública, sem acesso a contas.

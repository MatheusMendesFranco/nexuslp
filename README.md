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


## V11 — copy, simulador e formulário (branch de revisão)

Não publicar com push/merge na `main`: Workers Builds está conectado a ela.
A configuração e a operação real abaixo dependem da aprovação do titular.

- Copy comercial fornecida pelo titular, sem redesign. Canvas, paleta, fontes e interações preservados.
- Simulador: 600 / 15% / 10% / R$ 1.000 produz 90 oportunidades, 9 vendas potenciais, R$ 9.000/mês e R$ 108.000/ano. O cálculo puro em `dist/js/opportunities.mjs` é compartilhado por navegador e Worker; o servidor ignora totais enviados pelo cliente e recalcula.
- Formulários na primeira dobra e no final. POST nativo evita dados na query; o botão só é habilitado pelo JS, com WhatsApp em noscript. Apenas um envio concorrente por página; nenhum Lead no clique. `Lead` só após confirmação JSON 2xx, uma vez por ID, com consentimento de marketing. UTMs vão ao CRM; `fbclid` apenas com marketing. Nenhum dado de contato é enviado ao Pixel/dataLayer.
- `worker/index.js`: somente JSON same-origin, corpo até 8 KiB, validação, honeypot, mínimo de 2,5 s e janela de 2 h, rate limit best effort de 8 pedidos/minuto/IP por isolado. Cria Person, Note e NoteTarget; confirma somente após os três. Sem logs de conteúdo/segredos nem detalhes internos na resposta.
- `/linha-de-frente*` e `/balcao-digital*` redirecionam 301 para `/`. Os HTML históricos permanecem no repositório para regressões, mas `_redirects` precede os assets. `tools/serve.cjs` reproduz esses redirects no preview.

### Configuração futura pelo titular/Diretor (não executada nesta entrega)

1. Conferir o PR draft e resolver os trechos **[ADV]** da Política de Privacidade antes de publicar: base legal, retenção específica do formulário, operadores/transferências e dados de campanha.
2. Confirmar no painel o nome do Worker existente. `wrangler.jsonc` usa **nexuslp-v11-draft**, nome deliberado de revisão, não o identificador presumido da produção. Ajustá-lo somente na preparação autorizada. `main=worker/index.js`, assets `./dist`, binding `ASSETS`, `run_worker_first=["/api/*"]`; restante estático. Não configurar fallback SPA para a API.
3. Criar no Twenty chave exclusiva com a função mínima para criar `people`, `notes` e `noteTargets` e os campos utilizados. Validar Person + nota + vínculo em homologação; objetos de sistema podem exigir tratamento próprio. Não reutilizar chave administrativa nem conceder escrita de metadata para contornar erro de permissão.
4. Criar service token Cloudflare Access e autorizar via política Service Auth no aplicativo que protege Twenty, no escopo necessário a `/rest/`. Isso não remove o Access para usuários. Homologar que os headers de service token e Bearer juntos são aceitos.
5. Cadastrar como **secrets de runtime** do Worker, nunca em HTML/JS público ou no Git: `TWENTY_API_KEY`, `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET`, `TWENTY_URL=https://twenty.nexusfluxo.com`. O nome é público, o valor das credenciais não. `.dev.vars*` e `.wrangler/` são ignorados pelo Git; nenhum valor real foi lido/criado.
6. Turnstile é desligado se `TURNSTILE_SECRET` estiver ausente. Para ativar, cadastrar também `TURNSTILE_SITE_KEY` (pública), autorizar os hostnames de homologação/produção e conferir as políticas de conteúdo do site. O front obtém somente flag/site key por `/api/lead-config` e carrega o widget apenas se ligado. O servidor verifica token e hostname; falhas bloqueiam o envio. Não habilitar apenas um dos dois valores.
7. Validar configuração em ambiente/CI aprovado, sem publicar: comando sugerido `npx wrangler deploy --dry-run --outdir <pasta-temporaria>`. Não executado aqui; não foi instalado Wrangler. O build deve partir da raiz do repo e usar o Worker com assets, substituindo a configuração estática do painel apenas na janela autorizada.
8. Em homologação, conferir redirects 301, envio com chave mínima, criação/vínculo, erros, fallback e consentimento. Só depois o titular decide merge/publicação. Nenhum comando de deploy foi executado nesta implementação.

### Limitações explícitas do backend

Rate limit e idempotência são **por isolado**, não globais/duráveis. Mapas limitados a 2.000 IPs/500 envios; expiração de 60 s/10 min verificada nos próximos pedidos. Um retry no mesmo isolado reutiliza os IDs já confirmados de pessoa/nota/vínculo; respostas concluídas são reutilizadas. Não há transação distribuída no Twenty: falha/timeout pode deixar um cadastro parcial, e troca/evicção do isolado ou perda da resposta de criação pode permitir duplicação numa nova tentativa. Nenhuma exclusão/compensação destrutiva é feita. Em erro, conferir o registro antes de repetir indiscriminadamente; idempotência global exigiria persistência/coordenação adicional, fora desta configuração mínima. Honeypot e relógio do cliente são barreiras best effort, não prova de humanidade; Turnstile é opcional e requer homologação real.

### Validação local

`node --test --test-concurrency=1 tests/*.test.cjs` executa testes históricos e V11, com fetch do Worker mockado. `node tools/serve.cjs 8080` abre preview estático; não transmite ao Twenty. O endpoint de configuração local declara Turnstile desligado; POST sem mock é recusado, não simula sucesso real.

QA visual V11: `tools/v11-browser.mjs`. Usa Playwright/axe **já instalados** em um ambiente de QA apontado por `NEXUS_QA_PACKAGE` (caminho absoluto ao package.json desse ambiente), URL em `NEXUS_QA_URL=http://127.0.0.1:8080` e pasta de artefatos em `NEXUS_QA_OUTPUT`. Não instala dependências. Exige localhost, bloqueia requests externos e mocka `/api/lead`; usa um Chromium por vez, fecha em `finally` e cobre temas, mouse/toque, redução de movimento, erro, confirmação/Pixel e leitura sem JS. `tools/v8-browser.cjs` é a rotina histórica da oferta V8; não representa os fluxos atuais da V11.

Referências públicas da configuração: [Workers com assets](https://developers.cloudflare.com/workers/static-assets/binding/) e [redirects de assets](https://developers.cloudflare.com/workers/static-assets/redirects/). Só documentação pública foi consultada; nenhuma conta Cloudflare/Twenty ou VPS foi acessada.

# AgroDR — API de integração para sistemas de rega (RegaDR, Agrónic, SCADA e outros)

> **RegaDR:** desde o painel 2026-12-18.2 o RegaDR usa a API 2, descrita em [REGADR.md](REGADR.md) (só gestão de programas e registo de regas e fertirregas). O resto deste documento vale para os outros sistemas.

Esta é a forma única e simples de um sistema de rega enviar dados ao AgroDR e receber ordens dele.
Serve para o RegaDR (interface SCADA de rega e fertirrega), para programadores Agrónic (Progrés / VEGGA)
e para qualquer outro integrador.

## 1. Princípios

- **Só ligações de saída.** O sistema de rega é que chama o AgroDR (HTTPS, porta 443). Não é preciso abrir portas
  no router nem ter IP fixo.
- **Um token por sistema.** O dono da exploração cria a ligação no AgroDR (Definições › Rega › Ligar um sistema
  de rega) e recebe um token. O token só permite enviar dados e ler comandos desse sistema, de mais nada.
  Pode ser renovado ou anulado no AgroDR a qualquer momento.
- **Comandos assinados.** Se o dono autorizar comandos (parar, repor automático, iniciar programa), cada comando
  vem assinado (ECDSA P-256) por um dispositivo autorizado. O sistema de rega verifica a assinatura e aplica
  as suas próprias regras de segurança antes de executar; pode sempre recusar.
- **Idempotente.** Cada evento tem uma `chave` única: enviar o mesmo evento duas vezes não o duplica.

## 2. Pedido

`POST {URL}/rest/v1/rpc/rega_sincronizar`

Cabeçalhos:

| Cabeçalho | Valor |
|---|---|
| `apikey` | chave pública (anon) do AgroDR — vem no pacote de ligação |
| `Content-Type` | `application/json` |

Corpo (JSON):

| Campo | Tipo | Obrigatório | O que é |
|---|---|---|---|
| `p_token` | texto | sim | token do sistema |
| `p_estado` | objeto | não | estado atual (até 64 KB) — ver 3 |
| `p_eventos` | lista | não | até 300 eventos novos — ver 4 |
| `p_resultados` | lista | não | resultado dos comandos recebidos — ver 5 |
| `p_versao` | texto | não | versão do software do sistema (até 40 caracteres) |
| `p_comandos` | booleano | não | `true` se o sistema aceita comandos |
| `p_chaves` | lista | não | chaves públicas autorizadas no sistema (para mostrar no AgroDR) |

Resposta:

```json
{ "ok": true, "dispositivo": "uuid", "agora": 1766030400000,
  "comandos": [ { "id": "uuid", "pedido": { "v": 1, "d": "uuid-do-dispositivo", "acao": "parar", "n": "identificador-único", "t": 1766030400000 },
                  "assinatura": "base64url", "chave": "id-da-chave", "criado_em": "2026-12-18T02:00:00Z" } ] }
```

Recomenda-se chamar a cada 30 a 60 segundos (e logo a seguir a um evento importante).

## 3. Estado (`p_estado`)

```json
{
  "modo": "automatico",
  "setores": ["Setor 1 Pereiras", "Setor 2 Ameixeiras"],
  "em_rega": [ { "setor": "Setor 1 Pereiras", "programa": "P1 Manhã", "tipo": "programa",
                 "desde": "2026-12-18T06:00:00Z", "fim_previsto": "2026-12-18T07:30:00Z" } ],
  "programas": [ { "nome": "P1 Manhã", "tipo": "rega", "hora": "06:00", "dias": [1,1,1,1,1,0,0],
                   "setores": ["Setor 1 Pereiras"], "dur": "90 min", "execucao": "sequencial", "ativo": true } ],
  "alarmes": [ { "data": "2026-12-18 05:58", "desc": "Pressão baixa na bomba", "sev": "alta", "origem": "Bomba 1" } ],
  "lido_em": "2026-12-18T06:10:00Z",
  "agente": "nome-e-versao"
}
```

`modo`: `automatico`, `manual` ou `paragem`. Campos que o sistema não tenha podem ficar de fora.

## 4. Eventos (`p_eventos`)

Cada evento: `{ "tipo": "rega" | "alarme" | "modo", "chave": "texto único (1–120)", "quando": "ISO 8601", "dados": { … } }` (dados até 4 KB).

**Rega terminada** (entra sozinha no caderno de campo, no setor de rega com o mesmo nome):

```json
{ "tipo": "rega", "chave": "rega|Setor 1 Pereiras|1766037600000", "quando": "2026-12-18T06:00:00Z",
  "dados": { "setor": "Setor 1 Pereiras", "programa": "P1 Manhã", "origem": "programa",
             "inicio": "2026-12-18T06:00:00Z", "fim": "2026-12-18T07:30:00Z", "minutos": 90,
             "m3": 12.4, "fertilizantes": [ { "nome": "Nitrato de cálcio", "litros": 20 } ], "ce": 1.8, "ph": 6.2 } }
```

`m3`, `fertilizantes`, `ce` e `ph` são opcionais (se o sistema tiver contador ou sondas).

**Alarme**: `dados = { "data", "desc", "sev": "info|baixa|media|alta", "origem" }`.
**Mudança de modo**: `dados = { "de": "automatico", "para": "manual" }`.

## 5. Comandos e resultados

O `pedido` tem só estes campos: `v` (sempre 1), `d` (id do dispositivo), `acao`, `programa` (só na ação `programa`),
`n` (identificador único, 16–64 caracteres) e `t` (hora do pedido em milissegundos). Ações em `acao`: `parar`
(parar toda a rega e ficar em manual), `automatico` (repor o modo automático), `programa` (iniciar o programa indicado).

Antes de executar, o sistema deve:

1. verificar a assinatura ECDSA P-256 / SHA-256 de `pedido` (JSON canónico: chaves por ordem alfabética, sem espaços)
   com a chave pública `chave` autorizada localmente;
2. recusar pedidos com `d` de outro dispositivo, com `t` a mais de 2 minutos da hora do servidor (`agora` na resposta) ou com `n` já usado;
3. aplicar as regras de segurança próprias (pressostatos, níveis, comunicações).

Na chamada seguinte devolve: `p_resultados: [ { "id": "uuid-do-comando", "estado": "executado" | "recusado", "resultado": "texto curto" } ]`.

Comandos não entregues em 10 minutos expiram.

## 6. Exemplo (curl)

```sh
curl -s -X POST "$URL/rest/v1/rpc/rega_sincronizar" \
  -H "apikey: $ANON" -H "Content-Type: application/json" \
  -d '{"p_token":"'"$TOKEN"'","p_versao":"exemplo 1.0","p_estado":{"modo":"automatico","setores":["Setor 1"]},
       "p_eventos":[{"tipo":"rega","chave":"rega|Setor 1|1766037600000","quando":"2026-12-18T06:00:00Z",
       "dados":{"setor":"Setor 1","inicio":"2026-12-18T06:00:00Z","fim":"2026-12-18T07:30:00Z","minutos":90}}]}'
```

## 7. Erros

O servidor responde HTTP 4xx com `{ "message": "…" }`: `Token inválido.`, `Sistema de rega desconhecido ou desligado
do AgroDR.` (token anulado), `Estado demasiado grande.`, `Eventos a mais.`. Em falha de rede, guarde os eventos
e volte a enviá-los: a `chave` evita duplicados.

## 8. Implementação de referência

`agrodr_ligacao.py` (Python 3, sem dependências) e `agrodr_ligacao.js` nesta pasta: leem o painel local do RegaDR,
enviam estado e eventos e validam comandos assinados. Podem ser adaptados a qualquer outro sistema.

**RegaDR (painel 2026-12-18.2 ou mais recente, agente 2.0.0): ver [REGADR.md](REGADR.md) — API 2.** Com o RegaDR, o
AgroDR só gere os programas de rega (criar, alterar, apagar: `programa_gravar`, `programa_apagar`) e regista as regas e as
fertirregas (evento novo `fertirrega`, com litros estimados). Não pára a rega, não muda o modo nem inicia programas; já não
recebe alarmes nem mudanças de modo. Os pedidos valem 7 dias (o RegaDR está quase sempre sem internet). As alterações
necessárias no servidor (ações, tamanho do pedido, tipo de evento, resposta com os eventos aceites, prazo) estão na secção 3
do REGADR.md.

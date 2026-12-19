# RegaDR ↔ AgroDR: o que o AgroDR faz e como se configura (API 2)

**Para o projeto AgroDR** (quem desenvolve este site). Escrito pelo projeto Rega DR, a pedido do dono dos dois sistemas, a 18/12/2026.

Vale para os sistemas de rega do tipo `regadr`: painel RegaDR **2026-12-18.2** ou mais recente e agente `agrodr-ligacao` **2.0.0** ou mais recente. Recomendado: painel **2026-12-18.3** e agente **2.0.1** (secção 3.3: um pedido nunca fica perdido num reinício do Raspberry). As outras ligações (Agrónic, «Outro sistema») continuam como estão na [INTEGRACAO.md](INTEGRACAO.md).

Não mudar este contrato sem combinar com o projeto Rega DR. O painel e o agente são testados juntos com os ficheiros desta pasta (no Rega DR: `testes/t_agrodr.js`).

---

## 1. As funções do AgroDR com o RegaDR (só estas)

Palavras do dono: *«A única função do AgroDR é de gestão de programas de rega, e ter em seu registo as regas realizadas, assim como as fertirregas.»*

1. **Gerir os programas de rega do painel:** criar, alterar (também o nome) e apagar.
   - Só os programas de **rega**. Os programas de limpeza dos filtros e do agitador aparecem só para ver, e só se mudam no painel.
2. **Registar no caderno de campo:**
   - cada **rega** feita, por setor (já existe);
   - cada **fertirrega** feita, por depósito e por setor, com os **litros estimados** (novo).

**O AgroDR não faz:** parar a rega, repor o modo automático, iniciar programas, abrir setores, ligar bombas, mudar a configuração. Também já não recebe alarmes nem mudanças de modo. Estes comandos foram retirados a pedido do dono; o agente e o painel recusam-nos («Ação retirada: o AgroDR só gere os programas de rega»).

**Sem internet:** o local do RegaDR está quase sempre sem internet.
- Um pedido do AgroDR (gravar ou apagar um programa) **espera pela próxima ligação do Raspberry: até 7 dias**.
- As regas e as fertirregas ficam numa fila no Raspberry e chegam quando houver ligação.
- O AgroDR tem de mostrar isto ao utilizador: «À espera do RegaDR (sem ligação há 3 h)».

---

## 2. Como funciona

```
Site AgroDR ──rega_enviar_comando (pedido assinado)──> Supabase (rega_comandos)
                                                            │
Raspberry:  agrodr_ligacao.py ──HTTPS, só de saída──> rega_sincronizar(token)
              │  ▲   recebe os pedidos; verifica assinatura, prazo, repetição e chave
              │  └── lê rega_dados.jsp (127.0.0.1:8080): regas, fertirregas, programas e catálogo
              ▼
            127.0.0.1:8765 ──> agrodr_ligacao.js (no painel) ──> window.regaDR.comandoRemoto(...)
                                                                  (as mesmas regras do formulário «Novo programa»)
```

- O painel calcula tudo o que o AgroDR precisa e grava-o na sua base de dados, no bloco `paraAgroDR`:
  - os programas, com a definição e a versão de cada um;
  - o catálogo: o que um programa pode usar.
- O agente só passa esse bloco ao AgroDR, no estado (`p_estado`).
- **Fonte da verdade:** o painel. O AgroDR edita a partir do estado, e o painel confere a **versão** do programa. Se o programa mudou no painel entretanto, o pedido é recusado, e nunca se perde uma alteração feita no local.

---

## 3. O que o AgroDR tem de mudar no servidor (Supabase, `db/schema.sql`)

Proposta do Rega DR, **por testar no Supabase** (o Rega DR não tem a base de dados do AgroDR).

### 3.1 `rega_enviar_comando`

- **Ações:**
  - Para dispositivos `tipo = 'regadr'`, só `programa_gravar` e `programa_apagar`.
  - Recusar `parar`, `automatico` e `programa` («Ação retirada: o AgroDR só gere os programas de rega.»).
  - Os outros tipos ficam como estão.
- **Campos do pedido:** `v = 2`; `programa` até 80 caracteres; `versao` até 20; `def` é **texto** (JSON) até 8000 caracteres.
- **Tamanho:** o pedido de `programa_gravar` pode ter até 9000 bytes (hoje o limite é 600).

```sql
-- dentro de rega_enviar_comando, no lugar das verificações de ação e de tamanho:
if (select tipo from public.rega_dispositivos where id = p_disp) = 'regadr' then
  if p_pedido->>'acao' not in ('programa_gravar', 'programa_apagar') then raise exception 'Ação retirada: o AgroDR só gere os programas de rega.'; end if;
  if (p_pedido->>'v') is distinct from '2' or octet_length(p_pedido::text) > 9000 then raise exception 'Pedido inválido.'; end if;
  if coalesce(length(p_pedido->>'programa'), 0) > 80 or coalesce(length(p_pedido->>'versao'), 0) > 20 then raise exception 'Programa inválido.'; end if;
  if p_pedido->>'acao' = 'programa_gravar' and (jsonb_typeof(p_pedido->'def') <> 'string' or length(p_pedido->>'def') not between 2 and 8000) then raise exception 'Programa sem dados.'; end if;
else
  -- (as verificações de hoje: parar / automatico / programa, 600 bytes)
end if;
```

### 3.2 `rega_eventos` e `rega_sincronizar`

- **Novo tipo de evento:** `fertirrega`, no `check` da tabela e no `continue when` do `rega_sincronizar`.
- **A resposta diz que eventos aceita:** `'eventos', jsonb_build_array('rega', 'alarme', 'modo', 'fertirrega')`.
  - **Importante:** o agente só envia fertirregas depois de ver `fertirrega` nesta lista. Até lá, guarda-as no Raspberry (porque o servidor de hoje deitava-as fora sem avisar).
- **Prazo dos pedidos:** os pedidos pendentes de `programa_gravar` e `programa_apagar` expiram ao fim de **7 dias**, e não de 10 minutos. O agente aceita pedidos assinados há até 7 dias.

```sql
-- tabela
alter table public.rega_eventos drop constraint if exists rega_eventos_tipo_check;
alter table public.rega_eventos add constraint rega_eventos_tipo_check check (tipo in ('rega', 'alarme', 'modo', 'fertirrega'));
-- rega_sincronizar: aceitar o tipo novo
continue when jsonb_typeof(ev) <> 'object' or (ev->>'tipo') not in ('rega', 'alarme', 'modo', 'fertirrega') or ...;
-- rega_sincronizar: expirar
update public.rega_comandos set estado = 'expirado', atualizado = now()
 where dispositivo = d.id and estado = 'pendente'
   and criado_em < now() - case when pedido->>'acao' in ('programa_gravar', 'programa_apagar') then interval '7 days' else interval '10 minutes' end;
-- rega_sincronizar: resposta
return jsonb_build_object('ok', true, 'dispositivo', d.id, 'agora', (extract(epoch from now()) * 1000)::bigint, 'comandos', saida,
                          'eventos', jsonb_build_array('rega', 'alarme', 'modo', 'fertirrega'));
```

- **Opcional:** subir o limite do estado de 64 KB para 256 KB.
  - Com o limite de hoje, o agente corta o estado a 60 KB: se não couber, manda os programas sem a definição e marca `programas_incompletos: true`.
  - Nesse caso o AgroDR mostra os programas, mas não os deixa editar.
- **Cancelar:** acrescentar uma função `rega_cancelar_comando(p_cmd)`. Só o dono a usa, e só num pedido ainda `pendente` (passa a `expirado`). Assim, um pedido à espera do RegaDR pode ser cancelado.

### 3.3 Pedidos «entregues» sem resposta (19/12/2026)

- **No Raspberry (painel 2026-12-18.3 e agente 2.0.1), já está feito:**
  - o agente guarda em disco (`comandos.json`) os pedidos à espera do painel e as respostas que o AgroDR ainda não confirmou;
  - o painel lembra-se dos pedidos que já fez (pelo `id` do `rega_comandos`) e, se receber o mesmo pedido outra vez, devolve a mesma resposta, sem o fazer duas vezes.

  Assim, uma falha de energia entre «entregue» e a resposta já não deixa o pedido para sempre «entregue», nem bloqueia o programa no AgroDR (um pedido de cada vez por programa).
- **No servidor (proposta, por fazer pelo AgroDR):** para o caso raro de o Raspberry perder o disco, um pedido `entregue` sem resposta há mais de **24 horas** deve passar a `expirado`, com o resultado «Sem resposta do RegaDR (o Raspberry pode ter reiniciado): confirme o programa no painel.». Deve acontecer no `rega_sincronizar` e também quando o site lista os pedidos.

  ```sql
  update public.rega_comandos set estado = 'expirado', atualizado = now(),
         resultado = 'Sem resposta do RegaDR (o Raspberry pode ter reiniciado): confirme o programa no painel.'
   where dispositivo = d.id and estado = 'entregue' and atualizado < now() - interval '24 hours';
  ```
- **Pormenor no `rega_enviar_comando`:** um pedido sem `acao` passa a primeira verificação, porque `null not in (...)` não é verdadeiro. O Raspberry recusa-o na mesma, mas fica mais limpo com `coalesce(p_pedido->>'acao', '') not in ('programa_gravar', 'programa_apagar')`.

---

## 4. O que o AgroDR tem de mudar no site

### 4.1 Menu Rega (dispositivo RegaDR)

- **Sem botões de comando:** já retirados no pedido de integração n.º 1 deste repositório: «Parar a rega agora», «Repor o modo automático» e «Iniciar agora».
- **Programas:**
  - Mostrar os de `estado.programas`:
    - os de rega com `def`: nome, ativo, dias, hora, duração, setores, fertirrega e rega pulsada;
    - `a_decorrer`, `suspenso_ate`;
    - os outros tipos só com o nome, «só no painel».
  - Botões **+ Novo programa**, **Alterar** e **Apagar**: só para o **dono**, só num dispositivo autorizado no Raspberry, e só com `estado.api === 2`.
- **Formulário do programa:**
  - Os campos da secção 5.2. As escolhas vêm **só** do `estado.catalogo`: setores, bombas e depósitos de fertirrega.
  - Valores por omissão:
    - nome «Programa N», o primeiro livre;
    - ativo;
    - todos os dias;
    - 06:00 e 20 min;
    - sequencial;
    - a primeira bomba do catálogo;
    - sem fertirrega;
    - 1 rega;
    - não limpar os filtros no fim.
  - Aplicar no formulário as regras da secção 5.2, para avisar logo. O painel volta a conferir tudo.
  - **Sem bomba:** perguntar «Este programa não tem nenhuma bomba: só rega se a água chegar por gravidade. Gravar assim?». Só com o «sim» vai `sem_bomba: true`.
  - **Limpar os filtros no fim:** só se algum setor escolhido tiver `limpeza_filtros: true`.
  - **Fertirrega:** o modo só conta com 2 ou mais depósitos; com 1, vai `simultaneo`.
  - **Pré-rega e pós-rega:** mostrar como informação (`catalogo.prerega_min`, `catalogo.posrega_min`). A fertirrega de cada setor começa depois da pré-rega e acaba antes da pós-rega; estes tempos mudam-se no painel.
- **Pedidos:**
  - Enquanto um programa tiver um pedido `pendente` ou `entregue`, não deixar fazer outro ao mesmo programa. O segundo seria recusado, porque a versão muda.
  - Mostrar o estado de cada pedido (pendente, entregue, executado, recusado ou expirado) com o texto do resultado, que vem do painel.
  - Dar a opção de **Cancelar** um pendente (secção 3.2).
- **`estado.programas_incompletos`:** mostrar «Há demasiados programas para editar daqui; edite-os no painel.» e não deixar editar.
- **Estado:** pode continuar a mostrar o modo, «A regar agora» e a pausa, só como informação. Ajudam a perceber porque é que um programa não iniciou. Não há botões.

### 4.2 Caderno de campo

- **Regas (já existe):** atividade `rega` por evento `rega`, no setor do AgroDR escolhido para o setor do RegaDR, com `horas_rega` e `m3`.
- **Fertirregas (novo):** por cada evento `fertirrega`:
  - Uma atividade `tipo: 'fertilizacao'`, `operacao: 'Fertirrega'`, **por cada setor** de `dados.setores`, com o setor e as subparcelas escolhidos para esse setor do RegaDR. Com vários setores (rega simultânea), dividir os litros pela área das subparcelas. Se não houver área, dividir em partes iguais.
  - **Produtos** (`prods`):
    - Vêm da configuração «Depósitos de fertirrega do RegaDR → produtos» (secção 4.3): `q = litros × quantidade de produto por litro de solução`, na unidade do produto.
    - Se o depósito não tiver produtos configurados, a atividade fica sem `prods`, e a nota diz os litros.
  - **Nota**, por exemplo: «Registado pelo RegaDR: Depósito 1 · Setor 2 · Manhã · 06:05–06:16 (11 min · cerca de 27,5 L, estimado pelo RegaDR)». Se `dados.vazio`: «o depósito ficou vazio».
  - **Sempre** que houver litros, dizer que são **estimados**: o painel não mede o adubo. Calcula `litros por minuto do depósito × tempo`, com os litros por minuto que o operador configurou.
  - Identificador sem duplicados: `'rdrf-' + dispositivo(8) + '-' + chave + '-' + setor`.
  - Guardar também `regadr: {dispositivo, deposito, setores, programa, inicio, fim, minutos, litros, litros_estimados: true}`.
- **Importação:** como a das regas (`importarEventos`), com `tipo=eq.fertirrega` e uma marca própria em `ls` (`rega_evf_<exploração>`).

### 4.3 Definições › Rega (configuração)

- **Setores:** «Setores do RegaDR → setores do AgroDR» (já existe). Serve as regas e as fertirregas.
- **Depósitos de fertirrega (novo):** «Depósitos de fertirrega do RegaDR → produtos».
  - Para cada depósito de `estado.catalogo.depositos_fert`: um ou mais produtos do AgroDR (fertilizantes) e a quantidade por litro de solução (ex.: 0,12 kg/L).
  - Mostrar também os litros por minuto que o painel usa (`litros_min`). Se for 0: «sem estimativa de litros: configure no painel (Configurações → Depósitos de fertirrega → Litros por minuto)».
  - Quando o depósito é preparado com outra mistura, o utilizador muda aqui a quantidade por litro. Em alternativa, usa a atividade «Preparação do tanque de fertirrega» já existente: a mais recente desse depósito manda.
- **Comandos:** «Permitir que este dispositivo envie comandos» quer dizer, para o RegaDR, **gerir os programas**. No Raspberry: `sudo bash instalar_agrodr.sh --comandos sim`. Outro telemóvel ou computador: `--autorizar 'AGRODRK1.…'`.

---

## 5. O contrato (API 2)

### 5.1 Estado (`p_estado`), enviado pelo agente

```json
{
  "api": 2,
  "painel": "2026-12-18.2",
  "agente": "agrodr-ligacao 2.0.0",
  "lido_em": "2026-12-18T06:20:05+00:00",
  "modo": "automatico",
  "em_rega": [{"setor": "Setor 1", "programa": "Manhã", "tipo": "programa", "desde": "…", "fim_previsto": "…"}],
  "pausa": {"desde": "…"},
  "setores": ["Setor 1", "Setor 2"],
  "programas": [
    {"nome": "Manhã", "tipo": "rega", "versao": "1k3x9a", "gerivel": true, "a_decorrer": false,
     "suspenso_ate": "2026-12-19T06:00:00+00:00",
     "def": { "…": "ver 5.2" }},
    {"nome": "Limpeza noite", "tipo": "limpeza", "versao": "q8w2", "gerivel": false, "a_decorrer": false}
  ],
  "catalogo": {
    "setores": [{"nome": "Setor 1", "reserva": false, "limpeza_filtros": true}],
    "bombas": [{"nome": "Furo"}],
    "depositos_fert": [{"nome": "Depósito 1", "litros_min": 2.5}],
    "prerega_min": 5, "posrega_min": 4,
    "limites": {"programas": 100, "nome": 60, "repeticoes": 10, "duracao_min": 1499}
  }
}
```

- `modo`: `automatico`, `manual` ou `paragem` (o «Desligado (manutenção)» do painel). Só para ver.
- `pausa` só aparece com a rega em pausa no painel. `suspenso_ate` só aparece num programa suspenso.
- `catalogo.setores[].reserva: true`: depósito de reserva usado como «setor» (enche o depósito). O nome começa por «🪣 ».
- Não há alarmes nem senhas no estado.

### 5.2 Programa (`def`)

| Campo | Tipo | Regras (as do formulário do painel) |
|---|---|---|
| `nome` | texto | 1 a 60 caracteres; único no painel, sem contar maiúsculas; o painel troca `"` por `'` e tira `< > \` e o acento grave |
| `ativo` | true/false | obrigatório |
| `dias` | 7 × true/false | segunda, terça, quarta, quinta, sexta, sábado, domingo |
| `hora` | "HH:MM" | 00:00 a 23:59 |
| `duracao_min` | inteiro | 1 a 1499 (24 h 59 min); por setor (sequencial) ou de todos juntos (simultânea) |
| `execucao` | texto | `sequencial` ou `simultanea` |
| `setores` | lista de nomes | 1 ou mais, do `catalogo.setores`, sem repetidos; a ordem é a ordem de rega |
| `bombas` | lista de nomes | do `catalogo.bombas`, sem repetidos; pode ser vazia **só** com `sem_bomba: true` |
| `sem_bomba` | true/false | `true` só com `bombas: []` (confirmação de «rega sem bomba») |
| `fertirrega` | `{depositos, modo}` | `depositos`: nomes do `catalogo.depositos_fert` (`[]` = sem fertirrega); `modo`: `simultaneo`, `sequencial` ou `esvaziar` (só conta com 2 ou mais depósitos) |
| `repeticoes` | inteiro | 1 a 10 (rega pulsada) |
| `pausa_min` | inteiro | minutos entre regas; pelo menos 1 com `repeticoes` > 1; 0 com 1 rega |
| `limpar_filtros_no_fim` | true/false | `true` só se algum setor tiver `limpeza_filtros: true` |

- Nenhum outro campo é aceite.
- O programa volta no estado **exatamente** como foi gravado. Se o AgroDR mandar o mesmo `def` outra vez, o painel responde «já estava assim (nada mudou)».
- Limite: 100 programas no painel.

### 5.3 Pedidos (assinados)

Criar:
```json
{"v": 2, "d": "<id do dispositivo>", "acao": "programa_gravar", "def": "{\"nome\":\"Manhã\",…}", "n": "<16 a 64 hex aleatórios>", "t": 1797600000000}
```
Alterar (o `programa` é o nome **atual**; o nome novo vai no `def`):
```json
{"v": 2, "d": "…", "acao": "programa_gravar", "programa": "Manhã", "versao": "1k3x9a", "def": "{…}", "n": "…", "t": …}
```
Apagar:
```json
{"v": 2, "d": "…", "acao": "programa_apagar", "programa": "Manhã", "versao": "1k3x9a", "n": "…", "t": …}
```

- `def` vai como **texto** (`JSON.stringify(def)`), para a assinatura ser igual no navegador e no Raspberry.
- **Assinatura:** ECDSA P-256 / SHA-256 sobre `canon(pedido)`, isto é, o JSON com as chaves de **primeiro nível** por ordem alfabética, igual ao `canon` de `agrodr-rega.js`. Vai em base64url (`p_assinatura`), com o identificador da chave (`p_chave`).
- `versao`: a do programa no estado que o utilizador viu. Sem ela, um pedido de alterar ou apagar é recusado.
- `t`: hora da assinatura, em ms. O Raspberry aceita até **7 dias** (secção 1). `n` nunca se repete.

### 5.4 Resultados (vêm do painel, em `rega_comandos.resultado`)

| Caso | estado | resultado (exemplo) |
|---|---|---|
| criado | executado | `Programa «Manhã» criado.` (+ avisos: «o horário sobrepõe-se a …») |
| alterado | executado | `Programa «Manhã 2» alterado (era «Manhã»).` |
| alterado a decorrer | executado | `… está a decorrer. Esta rega continua como começou (…) e termina por volta das 06:40. As alterações contam a partir do próximo início.` |
| igual | executado | `O programa «Manhã» já estava assim (nada mudou).` |
| apagado | executado | `Programa «Manhã» apagado.` |
| versão diferente | recusado | `O programa «Manhã» foi alterado no painel depois de o AgroDR o ler. Abra-o outra vez no AgroDR (com o estado atualizado) e repita.` |
| regra do formulário | recusado | ex.: `Setor que não existe no painel: Setor 9.` · `Com mais de uma rega, a pausa entre regas tem de ser de pelo menos 1 minuto.` |
| apagar a decorrer | recusado | `O programa «Manhã» está a decorrer e não pode ser apagado. Tente quando terminar.` |
| não é de rega | recusado | `«Limpeza noite» não é um programa de rega: só se altera no painel.` |
| ecrã | recusado | `Este ecrã só observa…` · `O painel ainda está a arrancar…` · `O painel do RegaDR não respondeu (está aberto no ecrã?).` |
| painel antigo | recusado | `O painel RegaDR é antigo: atualize-o para 2026-12-18.2 ou mais recente…` |

Cada pedido, executado ou recusado, fica também no **registo de eventos** do painel (menu Histórico): «Comando remoto do AgroDR (gravar o programa «Manhã»): …».

### 5.5 Eventos

Rega (um por setor; uma rega com pausa chega em duas partes):
```json
{"tipo": "rega", "chave": "regadr|…", "quando": "…",
 "dados": {"setor": "Setor 1", "programa": "Manhã", "origem": "programa", "inicio": "…", "fim": "…", "minutos": 10.0, "m3": 1.25}}
```

Fertirrega (uma por depósito e por setor; muda o setor, a pausa ou o fim, começa outra):
```json
{"tipo": "fertirrega", "chave": "regadr-fert|…", "quando": "2026-12-18T06:05:00+00:00",
 "dados": {"deposito": "Depósito 1", "programa": "Manhã", "origem": "programa", "setores": ["Setor 1"],
           "inicio": "2026-12-18T06:05:00+00:00", "fim": "2026-12-18T06:16:00+00:00", "minutos": 11.0,
           "modo": "simultaneo", "vazio": false, "litros": 27.5, "litros_estimados": true, "litros_min": 2.5}}
```

- `origem`: `programa`, `manual` (rega manual do painel) ou `operador` / `outro`.
- `litros` só vem quando o depósito tem litros por minuto configurados no painel. É **sempre** uma estimativa: `litros_estimados: true`.
- `minutos`: o tempo em que o depósito esteve a despejar com a bomba de fertirrega ligada. As regas e fertirregas com menos de 12 s não se enviam.
- `vazio: true`: a boia de vazio do depósito estava ativa no fim (o depósito ficou vazio).

---

## 6. Configurar, passo a passo (para o dono)

1. **Painel RegaDR:** atualizar para **2026-12-18.3**.
   - Em *Configurações → Depósitos de fertirrega*, preencher os **Litros por minuto** de cada depósito: quanto sai por minuto durante a fertirrega. Mede-se uma vez, por exemplo pela descida do nível num minuto. Com 0, a fertirrega regista-se só com o tempo.
2. **Raspberry:** copiar o `instalar_agrodr.sh`, o `agrodr_ligacao.py` (2.0.1) e o `agrodr_ligacao.js` deste repositório, todos para a mesma pasta, e correr:
   ```
   sudo bash instalar_agrodr.sh 'AGRODR1.…'
   sudo bash instalar_agrodr.sh --verificar
   ```
   - Responder «sim» aos comandos remotos: sem isso, o AgroDR só vê os programas.
   - **Num Raspberry já ligado**, primeiro o painel e depois o agente: `sudo bash instalar_agrodr.sh --atualizar`. A configuração e as chaves ficam; não pede o código outra vez.
   - Atenção (corrigido a 19/12/2026): até ao instalador desta versão, o `--comandos sim` **não** punha o agente novo em `/opt/agrodr-ligacao` (só o código `AGRODR1.…` o fazia). Agora o `--atualizar` e o `--comandos` põem sempre o `agrodr_ligacao.py` que está junto do instalador. O `--verificar` mostra a versão que está a funcionar (1.ª linha).
3. **AgroDR**, em *Definições › Rega*:
   - ligar o sistema (se ainda não estiver);
   - escolher o setor do AgroDR de cada setor do RegaDR;
   - escolher os produtos de cada depósito de fertirrega;
   - confirmar que este dispositivo está autorizado.
4. **Experimentar:** criar um programa de teste no AgroDR, desativado. Ver que aparece no painel (Programação) e no registo de eventos. Apagá-lo no AgroDR.

---

## 7. Lista de verificação (quando tudo isto estiver feito)

- [ ] O menu Rega do RegaDR não tem «Parar», «Repor o automático» nem «Iniciar agora».
- [ ] Criar, alterar (também o nome) e apagar um programa no AgroDR: aparece igual no painel, e o resultado do painel aparece no AgroDR.
- [ ] Alterar no painel e depois no AgroDR, sem atualizar: o AgroDR mostra «foi alterado no painel…» e não estraga a alteração do painel.
- [ ] Com o Raspberry sem internet: o pedido fica «à espera do RegaDR» e é aplicado quando a ligação volta (até 7 dias).
- [ ] Cada regra da secção 5.2 é avisada no formulário. O painel recusa o resto com o motivo.
- [ ] Depois de uma rega com fertirrega: uma «Rega» por setor e uma «Fertirrega» por setor e depósito no caderno de campo, com os litros estimados e os produtos do depósito.
- [ ] Um depósito sem litros por minuto: a fertirrega entra só com o tempo.
- [ ] As fertirregas guardadas no Raspberry antes de o servidor as aceitar entram todas, sem duplicados.
- [ ] Nenhuma senha do RegaDR chega ao AgroDR.
- [ ] No Raspberry, `sudo bash instalar_agrodr.sh --verificar` mostra `agrodr-ligacao 2.0.1` na 1.ª linha.
- [ ] Desligar o Raspberry logo a seguir a um pedido ser «entregue ao painel»: depois de voltar a ligar, o pedido termina (feito ou recusado) e não fica «entregue».

---

## 8. Ficheiros desta pasta (versão 2.0.1)

- `agrodr_ligacao.py` (2.0.1):
  - pedidos à espera e respostas por confirmar guardados em `comandos.json` (secção 3.3);
  - estado com `paraAgroDR`;
  - eventos `rega` e `fertirrega`; as fertirregas ficam guardadas em `fila_fertirrega.json` até o servidor as aceitar;
  - pedidos `programa_gravar` e `programa_apagar` (v 2, 7 dias, `def` em texto).
- `agrodr_ligacao.js`: entrega o pedido ao painel (`window.regaDR.comandoRemoto`), com o `id`; reenvia a mesma resposta se o agente voltar a pedir; recusa se o painel for antigo (API 1).
- `instalar_agrodr.sh`:
  - novo `--atualizar`: põe o agente desta pasta (e o `agrodr_ligacao.js`, se os comandos estiverem ligados), reinicia e verifica, sem mudar a configuração;
  - o `--comandos sim` e o `--comandos nao` também põem o agente desta pasta (antes não o faziam: um Raspberry já ligado ficava com o agente antigo);
  - o texto da pergunta dos comandos remotos.
- Testes: `tests/regadr.test.mjs` (agente) e `tests/rega-menu.test.mjs` (menu Rega).

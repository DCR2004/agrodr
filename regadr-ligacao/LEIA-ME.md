# Ligação segura RegaDR ↔ AgroDR

Liga o menu **Rega** do AgroDR ao sistema **RegaDR** (Raspberry Pi + ScadaBR), quando o Raspberry tem internet.
Sem internet, o RegaDR funciona exatamente como antes. O agente guarda as regas numa fila e envia-as quando a ligação voltar.

## O que o AgroDR passa a ter

A única função do AgroDR com o RegaDR é **gerir os programas de rega** e **registar as regas e as fertirregas** feitas (painel RegaDR 2026-12-18.2 ou mais recente, agente 2.0.0; tudo em [REGADR.md](REGADR.md)):

- **Programas de rega:** o AgroDR vê os programas do painel e pode criá-los, alterá-los e apagá-los (opcional e desligado por omissão: precisa de «comandos» ligados no Raspberry). O painel aplica as mesmas regras do formulário «Novo programa» e recusa uma alteração em cima de outra feita no painel. O AgroDR **não** pára a rega, **não** muda o modo e **não** inicia programas.
- **Caderno de campo automático:** cada rega feita (setor, programa, início, fim, minutos e, com sensor de caudal, m³) e cada **fertirrega** (depósito, setores, minutos e litros **estimados**) entram sozinhas, no setor do AgroDR que escolher para cada setor do RegaDR.
- **Estado, só para ver:** modo, setores a regar e pausa da rega.

## Segurança

Nenhum sistema ligado à internet é impossível de atacar. Este foi desenhado para que um ataque não consiga mandar regar, nem mexer no RegaDR:

| Ameaça | Proteção |
|---|---|
| Alguém na internet entra no Raspberry | O Raspberry **não abre nenhuma porta**. É o agente que contacta o AgroDR, só por HTTPS de saída e com o certificado verificado. Não é preciso mexer no router. |
| Roubam a palavra-passe do AgroDR, ou atacam a base de dados ou o site | Cada pedido vai **assinado** (ECDSA P-256) por uma chave **não exportável**, que fica no navegador de quem o envia. O Raspberry só aceita chaves **autorizadas no próprio Raspberry**, com o instalador. Sem essa chave, ninguém consegue mexer nos programas, nem quem controle a base de dados. |
| Repetir um pedido antigo | Cada pedido tem um identificador único (guardado 8 dias) e vale **7 dias** depois de assinado, porque o RegaDR está quase sempre sem internet. O Raspberry recusa os repetidos e os fora de prazo, e o painel recusa uma alteração feita sobre uma versão antiga do programa. |
| Pedir outras ações (parar a rega, abrir um setor, mudar a configuração, ler senhas) | O agente e o painel só conhecem duas ações: gravar e apagar um programa de rega. O resto é recusado. O painel aplica **as regras do formulário de programas** (setores, bombas e depósitos que existem, tempos, rega pulsada, limpeza dos filtros…) e não apaga um programa a decorrer. |
| O token do Raspberry é roubado | O token só serve para enviar o estado deste sistema de rega e ler os comandos que lhe foram enviados (que continuam a precisar de assinatura). No AgroDR guarda-se só o resumo SHA-256 do token. Em *Definições › Rega › Novo código de instalação* o token antigo deixa de funcionar logo. |
| Fuga de dados do RegaDR | O agente envia só uma lista fechada de campos. **Nunca envia senhas nem configuração.** |
| Outro programa no Raspberry finge ser o painel | O servidor local do agente escuta só em `127.0.0.1` e só aceita pedidos do painel (verifica `Host` e `Origin`). |
| Um erro no agente | O agente corre como utilizador `agrodr`, sem privilégios, num serviço systemd isolado: sem acesso à pasta pessoal nem a dispositivos, sem poder escrever no sistema e só com rede. Só usa a biblioteca padrão do Python, sem pacotes de terceiros. |
| Abuso de pedidos | Só o **dono** da exploração envia pedidos, até 6 por minuto. Cada um fica registado no AgroDR e no registo de eventos do painel (menu Histórico). |

> **Recomendação para o RegaDR (independente desta ligação):** o `rega_dados.jsp` devolve a base de dados do painel, incluindo a senha do operador, a qualquer aparelho da rede local que abra a porta 8080. Se só o ecrã do próprio Raspberry usa o painel, convém limitar a porta 8080 ao próprio Raspberry, por exemplo com `ufw`. Se houver outros ecrãs na rede, limite-a aos endereços desses ecrãs.

## Instalar

1. No AgroDR: *Definições › Rega › + Ligar um sistema de rega* (é preciso ter conta e ser o **dono** da exploração). Escolha «RegaDR» e deixe marcado «Permitir que este dispositivo envie comandos», se quiser gerir os programas pelo AgroDR. Aparece um código `AGRODR1.…`, que **só é mostrado uma vez**.
2. Copie para o Raspberry, na mesma pasta, os três ficheiros: `instalar_agrodr.sh`, `agrodr_ligacao.py` e `agrodr_ligacao.js`.
3. No terminal do Raspberry (por SSH ou VNC), corra:

   ```
   sudo bash instalar_agrodr.sh 'AGRODR1.…'
   ```

   O instalador pergunta se aceita comandos remotos (no RegaDR: gerir os programas). Se responder que sim, copia o `agrodr_ligacao.js` para a pasta do painel. O painel RegaDR 2026-12-18.1 ou mais recente carrega-o sozinho (já tem a referência `src="agrodr_ligacao.js"`, por isso o instalador não lhe mexe). Nos painéis mais antigos junta uma linha antes de `</body>` no `rega_scada.html` (guarda uma cópia do original em `rega_scada.html.antes-agrodr`).
4. Em menos de um minuto, o sistema aparece «Ligado» no AgroDR. Em *Definições › Rega*, em «Setores do RegaDR → setores do AgroDR», escolha o setor do AgroDR que corresponde a cada setor do RegaDR. O estado e os programas ficam no menu *Rega*.
5. No painel RegaDR, em *Configurações → Depósitos de fertirrega*, preencha os **Litros por minuto** de cada depósito (para os litros estimados de cada fertirrega).

Outros comandos do instalador:

```
sudo bash instalar_agrodr.sh --verificar                 # estado e teste da ligação
sudo bash instalar_agrodr.sh --autorizar 'AGRODRK1.…'    # autorizar outro telemóvel ou computador
sudo bash instalar_agrodr.sh --comandos nao              # o AgroDR passa a só consultar
sudo bash instalar_agrodr.sh --comandos sim              # voltar a ligar (também depois de atualizar o RegaDR)
sudo bash instalar_agrodr.sh --atualizar                 # pôr a versão nova do agente (os ficheiros desta pasta)
sudo bash instalar_agrodr.sh --remover                   # retirar tudo deste Raspberry
journalctl -u agrodr-ligacao -f                          # registo do agente
```

**Ao atualizar o RegaDR** (novo `rega_scada.html`): o painel RegaDR **2026-12-18.1 ou mais recente** carrega o `agrodr_ligacao.js` sozinho, sempre que o ficheiro está na pasta do painel (o instalador põe-no lá com `--comandos sim` e tira-o com `--comandos nao`). Não é preciso fazer nada depois de atualizar. Nos painéis mais antigos a linha desaparece com a atualização: corra outra vez `sudo bash instalar_agrodr.sh --comandos sim`.

**Painel RegaDR 2026-12-18.2 ou mais recente (API 2, agente 2.0.0):**
- Os pedidos passam pelo próprio painel (`window.regaDR.comandoRemoto`): gravar um programa (criar ou alterar, também o nome) e apagar um programa de rega. Cada pedido fica no registo de eventos do painel, com o resultado.
- O painel grava na sua base de dados o bloco `paraAgroDR` (programas com a definição e a versão, e o catálogo de setores, bombas e depósitos de fertirrega); o agente envia-o no estado.
- O painel regista cada rega por setor (`regasSetores`, sem as pausas, com o volume) e cada fertirrega (`fertirregas`: depósito, setores, tempo e litros estimados). As fertirregas só são enviadas depois de o AgroDR dizer que as aceita (até lá ficam no Raspberry).
- Alarmes e mudanças de modo já não vão para o AgroDR.
- (Agente 2.0.1, painel 2026-12-18.3) Os pedidos à espera e as respostas por confirmar ficam em disco: uma falha de energia a meio já não deixa um pedido para sempre «entregue». O painel lembra-se dos pedidos que já fez e nunca faz o mesmo duas vezes.

**Atualizar o agente num Raspberry já ligado:** copie os três ficheiros novos para a mesma pasta e corra `sudo bash instalar_agrodr.sh --atualizar`. A configuração e as chaves ficam. O `--verificar` mostra a versão na primeira linha. (Até 19/12/2026 o `--comandos sim` não punha o agente novo; agora põe.)

## Como funciona

```
Painel RegaDR (Firefox no Pi) ──lê──> rega_dados.jsp (127.0.0.1:8080)
        ▲  grava / apaga programas                │
        │  (regras do formulário)                  ▼
agrodr_ligacao.js <──127.0.0.1:8765── agrodr_ligacao.py ──HTTPS (só saída)──> AgroDR (Supabase)
                                         verifica assinatura,                 rega_sincronizar(token)
                                         prazo, repetição, chave              rega_dispositivos / rega_eventos / rega_comandos
```

## Ligar outros sistemas de rega (Agrónic, VEGGA e outros)

- **Agrónic (Progrés):** os programadores Agrónic só comunicam com a nuvem **VEGGA** e com a Agrónic APP. Não há uma API pública documentada, por isso não se ligam diretamente. Exporte o histórico de rega no VEGGA ou no Agrónic PC (CSV) e importe-o em *Definições › Rega › Importar histórico de rega*: as colunas (data, hora, setor, duração, volume) são reconhecidas em português, espanhol ou inglês. Se a VEGGA lhe der acesso à API, este agente pode fazer a ponte da mesma forma segura. **Não dê a palavra-passe do VEGGA a outros programas.**
- **Outro sistema ou integrador:** no AgroDR, escolha «Outro sistema» para receber um token. O sistema chama, por HTTPS, `POST {url}/rest/v1/rpc/rega_sincronizar` com o cabeçalho `apikey` (a chave pública do projeto) e o seguinte corpo:

  ```json
  {"p_token": "rdr_…", "p_estado": {"modo": "automatico", "em_rega": [{"setor": "Setor 1", "programa": "Manhã", "desde": "2026-12-16T06:00:00+00:00"}],
   "programas": [], "setores": ["Setor 1"], "alarmes": []},
   "p_eventos": [{"tipo": "rega", "chave": "id-único", "quando": "2026-12-16T06:00:00+00:00",
     "dados": {"setor": "Setor 1", "programa": "Manhã", "inicio": "2026-12-16T06:00:00+00:00", "fim": "2026-12-16T06:20:00+00:00", "minutos": 20}}],
   "p_resultados": [], "p_versao": "o meu gateway 1.0", "p_comandos": false, "p_chaves": []}
  ```

  A resposta traz `agora` (hora do servidor, em ms) e os `comandos` pendentes. Quem aceitar comandos tem de verificar a assinatura, o prazo e a repetição exatamente como `agrodr_ligacao.py` (função `Comandos.validar`).

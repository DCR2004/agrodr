# Ligação segura RegaDR ↔ AgroDR

Liga o menu **Rega** do AgroDR ao sistema **RegaDR** (Raspberry Pi + ScadaBR), quando o Raspberry tem internet.
Sem internet, o RegaDR funciona exatamente como antes. O agente guarda as regas numa fila e envia-as quando a ligação voltar.

## O que o AgroDR passa a ter

- **Estado ao vivo:** modo (Automático, Manual ou Desligado), setores a regar (desde quando e até quando), programas e alarmes pendentes.
- **Caderno de campo automático:** cada rega feita (setor, programa, início, fim e minutos; com o painel RegaDR 2026-12-18.1 ou mais recente e um sensor de caudal, também o volume em m³) entra sozinha em *Rega/Fertirrega*. Fica no setor do AgroDR que escolher para cada setor do RegaDR.
- **Comandos remotos** (opcionais e desligados por omissão). Só há três: **parar a rega**, **repor o automático** e **iniciar um programa que já existe** no painel. Nada mais.

## Segurança

Nenhum sistema ligado à internet é impossível de atacar. Este foi desenhado para que um ataque não consiga mandar regar, nem mexer no RegaDR:

| Ameaça | Proteção |
|---|---|
| Alguém na internet entra no Raspberry | O Raspberry **não abre nenhuma porta**. É o agente que contacta o AgroDR, só por HTTPS de saída e com o certificado verificado. Não é preciso mexer no router. |
| Roubam a palavra-passe do AgroDR, ou atacam a base de dados ou o site | Cada comando vai **assinado** (ECDSA P-256) por uma chave **não exportável**, que fica no navegador de quem o envia. O Raspberry só aceita chaves **autorizadas no próprio Raspberry**, com o instalador. Sem essa chave, ninguém consegue mandar regar, nem quem controle a base de dados. |
| Repetir um comando antigo | Cada comando tem um identificador único e só vale **2 minutos**. O Raspberry recusa os repetidos e os fora de prazo. |
| Pedir outras ações (abrir um setor, mudar a configuração, ler senhas) | O agente e o painel só conhecem as três ações. O resto é recusado. O painel aplica **todas as regras do RegaDR**: pressostatos, relés de nível, autómatos sem comunicação, modo Desligado de manutenção, etc. |
| O token do Raspberry é roubado | O token só serve para enviar o estado deste sistema de rega e ler os comandos que lhe foram enviados (que continuam a precisar de assinatura). No AgroDR guarda-se só o resumo SHA-256 do token. Em *Definições › Rega › Novo código de instalação* o token antigo deixa de funcionar logo. |
| Fuga de dados do RegaDR | O agente envia só uma lista fechada de campos. **Nunca envia senhas nem configuração.** |
| Outro programa no Raspberry finge ser o painel | O servidor local do agente escuta só em `127.0.0.1` e só aceita pedidos do painel (verifica `Host` e `Origin`). |
| Um erro no agente | O agente corre como utilizador `agrodr`, sem privilégios, num serviço systemd isolado: sem acesso à pasta pessoal nem a dispositivos, sem poder escrever no sistema e só com rede. Só usa a biblioteca padrão do Python, sem pacotes de terceiros. |
| Abuso de comandos | Só o **dono** da exploração envia comandos, até 6 por minuto. Cada um fica registado no AgroDR e nos alarmes do painel (origem «AgroDR»). |

> **Recomendação para o RegaDR (independente desta ligação):** o `rega_dados.jsp` devolve a base de dados do painel, incluindo a senha do operador, a qualquer aparelho da rede local que abra a porta 8080. Se só o ecrã do próprio Raspberry usa o painel, convém limitar a porta 8080 ao próprio Raspberry, por exemplo com `ufw`. Se houver outros ecrãs na rede, limite-a aos endereços desses ecrãs.

## Instalar

1. No AgroDR: *Definições › Rega › + Ligar um sistema de rega* (é preciso ter conta e ser o **dono** da exploração). Escolha «RegaDR» e deixe marcado «Permitir que este dispositivo envie comandos», se quiser comandos. Aparece um código `AGRODR1.…`, que **só é mostrado uma vez**.
2. Copie para o Raspberry, na mesma pasta, os três ficheiros: `instalar_agrodr.sh`, `agrodr_ligacao.py` e `agrodr_ligacao.js`.
3. No terminal do Raspberry (por SSH ou VNC), corra:

   ```
   sudo bash instalar_agrodr.sh 'AGRODR1.…'
   ```

   O instalador pergunta se aceita comandos remotos. Se responder que sim, copia o `agrodr_ligacao.js` para a pasta do painel. O painel RegaDR 2026-12-18.1 ou mais recente carrega-o sozinho (já tem a referência `src="agrodr_ligacao.js"`, por isso o instalador não lhe mexe). Nos painéis mais antigos junta uma linha antes de `</body>` no `rega_scada.html` (guarda uma cópia do original em `rega_scada.html.antes-agrodr`).
4. Em menos de um minuto, o sistema aparece «Ligado» no AgroDR. Em *Definições › Rega*, em «Setores do RegaDR → setores do AgroDR», escolha o setor do AgroDR que corresponde a cada setor do RegaDR. O estado e os comandos ficam no menu *Rega*.

Outros comandos do instalador:

```
sudo bash instalar_agrodr.sh --verificar                 # estado e teste da ligação
sudo bash instalar_agrodr.sh --autorizar 'AGRODRK1.…'    # autorizar outro telemóvel ou computador
sudo bash instalar_agrodr.sh --comandos nao              # o AgroDR passa a só consultar
sudo bash instalar_agrodr.sh --comandos sim              # voltar a ligar (também depois de atualizar o RegaDR)
sudo bash instalar_agrodr.sh --remover                   # retirar tudo deste Raspberry
journalctl -u agrodr-ligacao -f                          # registo do agente
```

**Ao atualizar o RegaDR** (novo `rega_scada.html`): o painel RegaDR **2026-12-18.1 ou mais recente** carrega o `agrodr_ligacao.js` sozinho, sempre que o ficheiro está na pasta do painel (o instalador põe-no lá com `--comandos sim` e tira-o com `--comandos nao`). Não é preciso fazer nada depois de atualizar. Nos painéis mais antigos a linha desaparece com a atualização: corra outra vez `sudo bash instalar_agrodr.sh --comandos sim`.

**Painel RegaDR 2026-12-18.1 ou mais recente:**
- Os comandos remotos passam pelo próprio painel (`window.regaDR.comandoRemoto`), com todas as regras dele: o painel recusa iniciar um programa com a rega em pausa, com o programa suspenso, durante a limpeza dos filtros, com a bomba ocupada, com a hora por confirmar, fora do modo automático, ou com o painel em modo de observação. "Parar" pára também a rega manual e os setores abertos à mão. Cada comando fica no registo de eventos do painel.
- O painel regista cada rega por setor (`regasSetores`): o tempo em que o setor esteve mesmo aberto (sem as pausas) e o volume, quando há contador. Uma rega com pausa fica em duas partes. O agente envia estas regas ao caderno de campo, com `m3`; já não as calcula pelas execuções.
- No AgroDR aparecem a pausa da rega, os programas suspensos e o número de regas da rega pulsada. O botão "Iniciar agora" esconde-se quando o painel o iria recusar.
- Nomes da API ([INTEGRACAO.md](INTEGRACAO.md)): o modo "Desligado" do painel vai como `paragem`; a gravidade dos alarmes vai como `alta` (crítico), `media` (aviso) e `info`.

## Como funciona

```
Painel RegaDR (Firefox no Pi) ──lê──> rega_dados.jsp (127.0.0.1:8080)
        ▲  executa as 3 ações                     │
        │  (regras do RegaDR)                      ▼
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

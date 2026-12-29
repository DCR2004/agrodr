# AgroDR

Sistema de gestão agrícola para pomares, vinha e viveiros, em português. Funciona no navegador e no telemóvel, com ligação à Internet.

**Abrir a aplicação:** https://dcr2004.github.io/agrodr/

**Desenvolvedor:** Diogo Rodrigues

## Novidades da versão 3 (AgroDR)

- **Aspeto novo:** barra de aplicações, menu lateral por secções (Clima, Rega, Fertilização, Fitossanidade, Atividades, Custos, Mão de Obra, Definições) e botões «Nova Recomendação» e «Novo registo».
- **Painel:** estado de produção por cultura, mapa das parcelas, previsão de 7 dias, atividades aplicadas, tratamentos e intervalos de segurança, custos por subparcela, inventário, condições de pulverização hora a hora, notificações e análises.
- **Novas funções:** recomendações técnicas que se aplicam com um clique, alertas configuráveis, anexos em todos os registos, presenças, planos de fertilização, documentos, parcelas e zonas homogéneas com mapa.
- **Novos tipos de registo:** plano de fertilização, tanque de fertirrega e leitura de contador. Os registos têm também hora de início, data de fim, n.º de recomendação, responsável e «incluir no relatório».
- **Importação completa de outro sistema:** todas as configurações e registos desde o primeiro, com todos os campos e etiquetas, documentos, custos e anexos.
- **Administração:** a base de dados guarda os utilizadores e, dentro de cada exploração, todos os registos. O administrador pode:
  - criar utilizadores e confirmá-los;
  - dar e retirar acessos e o papel de administrador;
  - pedir a redefinição da palavra-passe;
  - ver, editar e apagar qualquer registo de qualquer exploração.

## O que faz

- **Caderno de campo** com 8 tipos de registo: pulverização, fertilização, operação cultural, colheita, rega, observação, análise e controlo biológico.
- **Custo automático de cada atividade.** Soma:
  - as horas de cada trabalhador e máquina × o custo por hora;
  - os produtos ao preço médio de compra;
  - os serviços contratados.

  O custo é repartido pelas subparcelas conforme a área.
- **Catálogo SIFITO (DGAV).** Tem os cerca de 1 900 produtos fitofarmacêuticos autorizados em Portugal e os seus cerca de 75 000 usos, verificados e atualizados sozinhos todos os dias a partir das 00:00 (hora de Portugal; o GitHub pode atrasar o início algumas horas). A página mostra a data da última verificação.
- **Cópias de segurança.** O servidor faz uma cópia de tudo (menos palavras-passe) a cada 24 horas, confirma-a pela impressão digital e guarda as últimas 3. Em Administração › Cópias de segurança o administrador vê-as, descarrega-as, faz uma na hora e liga o seu Google Drive: um pequeno programa na conta Google dele vem buscar as cópias e os anexos todos os dias. Repor num servidor novo: `scripts/repor-copia.mjs`. Ensaio completo num Supabase local: `tests/copias-servidor.mjs`. Os anexos escolhidos sem rede ou antes de entrar na conta seguem para a conta depois de cada sincronização (`ANX.enviarPendentes`), para também ficarem protegidos.
- **Registos repetidos.** Ao guardar um registo do caderno, um documento, uma compra, uma venda ou um custo que parece já existir, mostra os dois lado a lado e pergunta. Atividades de Campo › Registos repetidos junta os que já existem: compare e escolha «Juntar num só», «Apagar este» ou «São diferentes». Ao importar um ficheiro, as linhas que já existem ficam por marcar. Nada se apaga sem confirmação.
- **Registo eletrónico dos tratamentos.** Fitossanidade › Registo eletrónico junta os dados do Regulamento de Execução (UE) 2023/564 e da Lei n.º 26/2013: código OEPP da cultura (do SIFITO), estado BBCH, localização, área, dose, inimigo, aplicador e estabelecimento de venda. Diz o que falta em cada tratamento e exporta para Excel no modelo da DGAV. Só cobre tratamentos de superfícies (não os de espaços fechados nem os de sementes).
  - Procura por nome, substância ativa, n.º de autorização, cultura e função.
  - Ao adicionar um produto, a ficha vem preenchida com o IS, a dose máxima e o n.º de aplicações das suas culturas.
  - Cada pulverização é verificada contra os usos autorizados na cultura de cada subparcela: dose por ha e por hL, número de aplicações, alvo e prazo de utilização.
  - Há um alerta quando a autorização de um produto em stock está a terminar, ou quando o produto sai do SIFITO.
- **Relatórios em PDF, Excel e CSV**, com gráficos:
  - caderno de campo oficial, com n.º de autorização, aplicador e assinatura;
  - lucros e prejuízos por hectare, cultura e subparcela;
  - custos de produção;
  - atividades;
  - colheitas;
  - vendas;
  - inventário e movimentos;
  - nutrientes N-P-K aplicados;
  - fitossanidade;
  - rega;
  - mão de obra;
  - máquinas.
- **Base de dados PostgreSQL** (Supabase):
  - contas de utilizador;
  - várias pessoas por exploração (dono, editor, leitor);
  - segurança por linha;
  - vistas SQL para consultas.

  O AgroDR precisa sempre de Internet. Sem ligação, um ecrã diz que não é possível aceder ao site (`agrodr-rede.js`) e sai sozinho quando ela volta. Uma alteração apanhada a meio da falha segue para a conta nessa altura.
- **Colheita e vendas.** Custos › Vendas compara, em cada ano de colheita e fruta, os quilos colhidos com os vendidos e mostra onde pode estar a diferença. «Fechar campanha» dá um destino à fruta sem venda (ou uma razão à vendida a mais) em registos próprios, sem mudar colheitas nem vendas (`fruta.js`, `agrodr-fruta.js`).
- **Registo de tempos de trabalho.** Mão de Obra › Registo de tempos mostra o início, os intervalos e o fim de cada dia de cada trabalhador, com os totais por dia e por semana, a partir do caderno de campo e das ordens de trabalho, e diz o que falta. Cada dia pode ser corrigido e a folha do mês sai em PDF para assinar (artigo 202.º do Código do Trabalho; `tempos.js`, `agrodr-tempos.js`).
- **Stock de produtos** com preço médio, desconto automático a cada aplicação, stock mínimo e validade dos lotes.
- **Embalagens de quem compra a fruta** (palotes, caixas…). Não são vendas nem compras: o comprador entrega-as vazias com guia de transporte e voltam com a fruta. Cada venda ou guia de remessa indica quantas foram, no mesmo registo; Custos › Embalagens mostra a conta de cada empresa (recebidas, entregues com a fruta, por devolver), avisa quando saem mais do que as que entraram e tem relatório próprio. «Palotes 40» lido numa fatura, num ficheiro importado ou escrito como produto passa para o seu lugar.
- **Vendas e outras receitas** (subsídios, serviços prestados). A receita é atribuída a cada subparcela pelo lote, ou pela colheita da mesma fruta nos dias anteriores à venda.
- **Rentabilidade** por subparcela, cultura, hectare e quilo, com o custo por kg.
  - Os custos gerais podem ficar à parte, ou ser repartidos por área ou pelo n.º de plantas.
  - Os investimentos são amortizados pela vida útil.
- **Rega:**
  - setores com caudal;
  - registo de regas e fertirregas, com os m³ calculados pelo caudal × horas;
  - plano de rega por setor em horas (ET0 × Kc − chuva).
- **Fitossanidade:**
  - quadro «pode colher hoje?» por subparcela;
  - substâncias ativas aplicadas;
  - observações de pragas.
- **Alertas:**
  - intervalo de segurança;
  - dose e número de aplicações;
  - stock e validade;
  - autorizações SIFITO;
  - manutenção das máquinas;
  - tarefas em atraso;
  - geada;
  - vendas sem valor.
- **Tarefas, rastreabilidade de lotes, clientes e fornecedores.**
- **Clima** com o [Open-Meteo](https://open-meteo.com/): previsão de 7 dias, janelas de pulverização, horas de frio e graus-dia.
- **Importação de dados de outro sistema** e cópia de segurança em JSON.

## Base de dados

O esquema está em [`db/schema.sql`](db/schema.sql).

- **Tabelas:**
  - `exploracoes`;
  - `membros`, com o papel de cada pessoa;
  - `registos`: uma linha por registo da aplicação, com os campos em JSON.
- **Vistas com colunas:**
  - `v_subparcelas`;
  - `v_produtos`;
  - `v_atividades`;
  - `v_aplicacoes`;
  - `v_horas`;
  - `v_vendas`;
  - `v_compras`;
  - `v_custos`;
  - `v_resumo`.
- **Regras de acesso por linha (RLS):** cada utilizador só vê as explorações de que é membro. Os leitores não alteram nada.
- **Alterações em vários dispositivos:** vence a mais recente. O servidor ignora uma alteração mais antiga do que a que tem guardada.

Para instalar:

1. Crie um projeto em [supabase.com](https://supabase.com).
2. No *SQL Editor*, corra o ficheiro `db/schema.sql`. Pode voltar a corrê-lo sem perder dados.
3. Em *Project Settings › API*, copie o endereço do projeto e a chave pública (*anon* ou *publishable*).
4. Ponha-os em `config.js`, ou escreva-os na aplicação em *Automatismos e definições › Base de dados*.
5. Crie a conta e a exploração na aplicação. Os registos que já estão no dispositivo são enviados para a base de dados.

A chave pública pode estar no código da página: quem protege os dados são as regras de acesso.

## Catálogo SIFITO

A ação [`Catálogo SIFITO`](.github/workflows/sifito.yml) corre todas as segundas-feiras e pode também ser lançada à mão em *Actions*. Funciona assim:

1. Lê as listas públicas de produtos e de usos autorizados do [SIFITO](https://sifito.dgav.pt) da DGAV.
2. Compacta-as em `dados/sifito/`, com uma lista de produtos, um índice por cultura e um ficheiro de usos por produto.
3. Se o catálogo mudou, faz commit e volta a publicar o site.

Se o SIFITO devolver muito menos registos do que da última vez, a ação recusa substituir o catálogo.

## Sincronização com o GitHub (opcional)

Em alternativa, ou além da base de dados, os registos podem ser copiados para um ficheiro JSON num repositório GitHub **privado** seu, com histórico. Precisa de um [token fine-grained](https://github.com/settings/personal-access-tokens/new) só para esse repositório, com *Contents: Read and write*. O token fica guardado apenas no navegador.

## Testes

Cada envio corre três verificações (ver *Actions*):

1. Testes dos cálculos, dos relatórios (PDF, Excel, CSV), do SIFITO e da base de dados: `npm test`.
2. Teste num navegador real com o Playwright: `npm run e2e`. Usa a exploração de exemplo, o catálogo SIFITO, os relatórios, a rega, o telemóvel e a importação de dados.
3. O mesmo teste no site publicado no GitHub Pages.

Bibliotecas incluídas em `vendor/`: [jsPDF](https://github.com/parallax/jsPDF) e [jsPDF-AutoTable](https://github.com/simonbengtsson/jsPDF-AutoTable), ambas com licença MIT. O Excel é gerado sem bibliotecas externas.

Fonte dos dados fitofarmacêuticos: SIFITO, DGAV. Confirme sempre o rótulo do produto antes de aplicar.

## Licença

MIT.

### Ligação ao RegaDR e a outros sistemas de rega

O menu **Rega** mostra os sistemas de rega ligados. Para cada um mostra o estado ao vivo, os setores a regar, os programas e os alarmes, e cada rega feita entra no caderno de campo. No RegaDR, gere os programas de rega com pedidos assinados. Instalação e modelo de segurança: [regadr-ligacao/LEIA-ME.md](regadr-ligacao/LEIA-ME.md). O AgroDR comunica só com o RegaDR: não há ligação a outros sistemas de rega.

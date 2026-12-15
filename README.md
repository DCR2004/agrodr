# AgroGestor

Gestão agrícola para pomares e vinha, em português, que funciona no navegador e no telemóvel, mesmo sem rede no campo.

**Abrir a aplicação:** https://dcr2004.github.io/agrogestor/

## O que faz

- **Caderno de campo** com 8 tipos de registo: pulverização, fertilização, operação cultural, colheita, rega, observação, análise e controlo biológico.
- **Custo automático de cada atividade:** horas de cada trabalhador e máquina × custo/hora, produtos ao preço médio de compra e serviços contratados, repartido pelas subparcelas conforme a área.
- **Stock de produtos** com preço médio, desconto automático a cada aplicação, stock mínimo e validade dos lotes.
- **Vendas e outras receitas** (subsídios, serviços prestados), com a receita atribuída a cada subparcela pelo lote ou pela colheita da mesma fruta nos dias anteriores à venda.
- **Rentabilidade** por subparcela, cultura, hectare e quilo, com o preço de equilíbrio (custo por kg). Os custos gerais podem ficar à parte ou ser repartidos por área ou por nº de plantas. Os investimentos são amortizados pela vida útil.
- **Previsto e real:** a produção e o preço previstos de cada subparcela, comparados com o que aconteceu.
- **Alertas e automatismos:**
  - intervalo de segurança (com aviso se se colher dentro dele);
  - dose acima do máximo e número máximo de aplicações;
  - stock baixo ou negativo e validade dos produtos;
  - manutenção das máquinas pelas horas de trabalho;
  - tarefas em atraso, geada e vendas sem valor.
- **Tarefas** com responsável e repetição automática.
- **Rastreabilidade de lotes:** colheitas, tratamentos nas subparcelas de origem (com verificação do intervalo de segurança) e vendas.
- **Clima** com dados do [Open-Meteo](https://open-meteo.com/):
  - previsão de 7 dias e janelas de pulverização;
  - horas de frio e graus-dia acumulados;
  - necessidade de rega por subparcela (ET0 × Kc − chuva).
- **Relatórios em CSV:**
  - caderno de campo;
  - atividades;
  - rentabilidade;
  - inventário;
  - entradas e saídas de dinheiro.
- **Cópia de segurança e importação:**
  - cópia de segurança em JSON;
  - importação da extração do Wisecrop.

## Onde ficam os dados

Os registos ficam no navegador de cada dispositivo. Nada é enviado para este repositório.

Para ter os mesmos dados no telemóvel e no computador, e uma cópia com histórico, ligue a **sincronização com o GitHub** em *Automatismos e definições*:

1. Crie um repositório **privado**, por exemplo `agrogestor-dados`.
2. Crie um [token fine-grained](https://github.com/settings/personal-access-tokens/new) só para esse repositório, com a permissão *Contents: Read and write*.
3. Escreva o utilizador, o repositório e o token na aplicação. O token fica guardado apenas nesse navegador.

A aplicação grava o ficheiro `agrogestor-dados.json` nesse repositório. Em cada registo, a versão mais recente ganha, e os registos apagados também se sincronizam.

## Importar do Wisecrop

O comando de relatório de custos do Claude extrai do Wisecrop as subparcelas, os custos por subparcela, as colheitas e as vendas para um ficheiro JSON. Em *Relatórios e dados › Importar*, escolha esse ficheiro:

- as compras e as vendas ficam separadas;
- as alfaias e as infraestruturas passam a investimentos amortizados;
- as colheitas registadas num grupo são repartidas pelas subparcelas do grupo.

## Testes

Cada envio para o GitHub corre três verificações (ver *Actions*):

- **Testes dos cálculos:** `npm test`.
- **Teste no navegador:** `npm run e2e`. Simula um utilizador com os dados de exemplo: regista um tratamento com dose errada e corrige-a, confirma o stock e os alertas, marca uma tarefa recorrente, exporta, importa, recarrega e verifica o ecrã do telemóvel.
- **O mesmo teste no site publicado**, depois de cada publicação no GitHub Pages.

## Ideias de outros sistemas

O desenho segue o Wisecrop e alguns sistemas livres:

- o [farmOS](https://github.com/farmOS/farmOS), com registos ligados a ativos e uso sem rede;
- o [LiteFarm](https://github.com/LiteFarmOrg/LiteFarm), com lucro por cultura e receitas e despesas personalizadas;
- o [Ekylibre](https://github.com/ekylibre/ekylibre), com custos por intervenção;
- o [Tania](https://github.com/usetania/tania).

## Licença

MIT

# Regras de negócio da V-CORP — consolidado para validação

**Fontes:** código do ERP (`erpvf-backend` e `erpvf-frontend`), os 38 FAQs do Painel, o README do Painel, as respostas do Inácio em 10/11/2026 e uma consulta somente de leitura ao banco `eadconcept4` do ERP (configurações e catálogos, sem dados pessoais).

**Como ler:** isto é o que o código, os FAQs e o banco dizem hoje, com as correções do Inácio. O que ele validou está na seção 0. O que continua em aberto está na seção 9.

**Grau de conferência:** conferi eu mesmo no código o vocabulário (seção 1), as etapas dos três pipelines (seção 3), o vencimento no dia 22 e o da comissão no dia 15. O restante vem da leitura dividida em quatro frentes, com o arquivo de origem de cada regra nos relatórios detalhados.

---

## 0. Validado pelo Inácio (10/11/2026)

- **Licenciado = V-Partner.** "Licenciado" era o nome antigo do parceiro de negócio com contrato assinado que indica empresas. Virou "V-Partner" no rebranding e na troca de CNPJ (de Valor Fiscal para V-CORP). O V-Partner só usa o Painel; não tem acesso ao ERP.
- **Unidades × bandeiras.** VF-Consultoria, VF-Revisão, VF-SP e VF-SC são unidades da Valor Fiscal. V-TAX, V-BANKING, V-BUSINESS e V-TECH são bandeiras (sub-marcas) da V-CORP, não unidades nem escritórios separados. Uma coisa não se relaciona com a outra.
- **Diagnóstico negativo.** A regra é: chega em Pré-contrato e só pode ser declinado. Não se leva card negativo para negociação.
- **Aditivo contratual não existe na prática.** O cliente sempre assina um contrato novo. O "aditivo" do ERP é uma mudança que começou e não andou.
- **Baixa errada que já gerou comissão:** é um defeito ainda sem solução definida.
- **Desfazer cobrança de êxito:** não é possível pela tela; solução a definir.
- **Declinar durante a análise:** quando algo impede a análise de prosseguir; o exemplo típico é não haver procuração do e-CAC. Os casos variam.
- **Com Pendência** serve para qualquer pendência, não só falta de acesso.
- **Pagamento a menor:** o saldo da parcela é atualizado e ela fica "Pago Parcial". **Pagamento a maior:** o ERP não trata; o cenário não foi previsto e até hoje não aconteceu.
- **Pagamento bancário:** precisa de uma conta de saída e uma de destino, que podem ser duas contas da mesma pessoa.
- **Cancelar NFS-e autorizada:** cancela-se direto no ambiente da prefeitura e depois clica-se para atualizar o status no ERP. (No código, a sincronização com o PlugNotas reconhece a nota cancelada e grava o status "Cancelado" com a data do cancelamento.)
- **Valores (conferem com o banco):** fee padrão 30%; comissão do gestor 15% para cliente novo em venda direta (sem contrato anterior e sem V-Partner), 5% para cliente antigo e/ou com V-Partner, 10% para cliente antigo fechando o serviço de Despesas Operacionais; comissão padrão do V-Partner 20%, podendo haver percentual próprio na ficha; faturamento de corte do jurídico R$ 500.000,00.

---

## 1. Vocabulário (o código usa nomes diferentes da tela)

| Na tela | No código | O que é |
|---|---|---|
| Gestor de Negócios | `employee` | Dono da carteira de clientes; recebe comissão; pode estar ligado a um usuário |
| Licenciado (hoje "V-Partner") | `graduate` | Parceiro com contrato assinado que indica empresas; vinculado a um ou mais gestores; recebe comissão; não acessa o ERP |
| Funcionário | `collaborator` | Só aparece como pagador/recebedor no financeiro |
| Fornecedor | `provider` | Recebedor de contas a pagar |
| Empresa Matriz/Filiais, "Unidade" | `company` | Empresa do grupo. Rótulos nos cards: VCORP, VF-CONSULTORIA, VF-REVISÃO, VF-SP, VF-SC |
| Cliente PJ / PF | `type_client` 0 / 1 | |
| Card | grupo de serviços do diagnóstico ou do contrato | O que anda nos pipelines |
| Forma de Aproveitamento | tipo de controle | No banco: Restituição, Compensação, Ressarcimento e Gestão de Passivos |
| Classificação | risco do crédito | Crédito Verde / Amarelo / Vermelho |
| Via de Recuperação | | Administrativa / Judicial |
| Com Pendência | etapa `sem_acesso` | "Estacionamento" de card travado, com motivo |

---

## 2. O que a empresa faz (FAQs do Painel, V-TAX)

- **Serviço:** auditoria tributária administrativa para achar créditos recuperáveis (valores pagos indevidamente ou a maior) e analisar passivos.
- **Formas de reaver o crédito:** ressarcimento e restituição devolvem dinheiro; compensação abate débitos próprios administrados pela Receita Federal (IN RFB 2.055/21).
- **Prazo:** em geral 5 anos (decadência e prescrição).
- **Remuneração:** normalmente por êxito, um percentual sobre o valor efetivamente recuperado; cada produto tem política própria.
- **Papel do parceiro licenciado:** aproxima o cliente, entende a dor inicial, explica o produto de forma geral e conecta com a empresa. Não atua tecnicamente.
- **O que o parceiro não pode:** prometer valores ou resultados; negociar prazos, valores ou condições (isso é da área comercial interna); alterar contrato sem autorização.
- **"Quanto posso recuperar?":** só depois da auditoria técnica, nunca antes.
- **O que o parceiro envia para iniciar:** formulário de entrada e documentos (SPEDs, notas fiscais, folha, DARFs).
- **SPED Contribuições:** indispensável para apurar PIS/COFINS.
- **Procurações:** para acesso ao e-CAC, SPEDs e sistemas.
- **Comissão do parceiro:** acompanha o contrato, desde que a aproximação tenha sido registrada.
- **Sem créditos:** o relatório final indica a inexistência e possíveis recomendações.
- **Setores que mais geram crédito:** revendas de combustíveis, distribuidoras, indústrias, clínicas médicas, transportadoras, Simples Nacional com produtos monofásicos.
- **Teses citadas:** conceito de insumo (STJ, REsp 1.221.170/PR), monofásicos no Simples, verbas indenizatórias da folha (INSS), clínicas equiparadas a hospitais (IRPJ/CSLL), salário-educação de produtor rural PF e cartórios, transação tributária (Lei 13.988/2020).

---

## 3. Fluxo ponta a ponta no ERP

O card tem uma única etapa atual, lida por três quadros: Pipeline Comercial, Pipeline Operacional (menu "Auditoria de Créditos") e Pipeline Jurídico.

### 3.1 Etapas do Pipeline Operacional (em ordem)

Entrada → Baixa de Documentos → Em Análise → (Aguardando Jurídico → Em Análise Jurídico) → Pré-contrato → Controle Inicial → Levantamento de Créditos → Apresentação Cliente → Realização do Pedido → Controle do Pedido → Concluído. Fora da sequência: Com Pendência e Declinado.

### 3.2 Colunas do Pipeline Comercial

Diagnóstico em Análise (espelha toda a fase de análise) → Pré-contrato → Em Negociação → Enviado para Assinatura → Checklist dos Documentos → Enviado para Execução (espelha a execução) → Concluído; mais Com Pendência e Declinado.

### 3.3 Pipeline Jurídico

Aguardando Jurídico → Em Análise Jurídico (as duas de trabalho); depois só acompanha, em colunas espelho. Só mostra cards que passaram pelo jurídico.

### 3.4 Passo a passo

1. **Cliente** é cadastrado (seção 4).
2. **Novo Diagnóstico** (Comercial): cliente ativo, gestor, licenciado opcional, tipo de acesso ao e-CAC e os grupos de serviço. Nasce um card por grupo, em Entrada.
3. **Baixa de Documentos:** ao avançar de Entrada, o sistema pede ao robô ReceitanetBX a baixa dos documentos do CNPJ.
4. **Em Análise:** a auditoria marca os serviços aptos ("Positivo"), valores, Classificação, Via e Forma de Aproveitamento, e preenche a Análise da Empresa.
5. **Jurídico**, se o card se enquadrar (seção 5.3). O jurídico ajusta as teses, lança Serviços Jurídicos e entrega ao comercial.
6. **Pré-contrato:** a devolutiva em PDF é anexada ao cliente e o gestor recebe e-mail "Diagnóstico positivo/negativo — cliente".
7. **Em Negociação:** ao avançar, **nasce o contrato**; só os serviços aptos são copiados, com as comissões congeladas. O comercial gera o contrato pelo modal.
8. **Enviado para Assinatura:** envio à D4Sign.
9. **Checklist dos Documentos:** quando todos assinam. Os Serviços Jurídicos viram contas a receber.
10. **Execução:** o comercial avança (checklist sem pendência e contato da contabilidade completo) e o card entra em Controle Inicial. Daí em diante só o operacional move.
11. **Realização do Pedido:** registram-se PER/DCOMPs, valores extemporâneos (EFD-Contribuições) ou processos do Simples Nacional.
12. **Controle do Pedido:** nascem as entradas de crédito; lançam-se as saídas (compensações e pagamentos).
13. **Geração de Honorários** (Financeiro): cobra o êxito sobre as saídas (seção 7).
14. **Recebimento** gera a comissão de gestor e licenciado (seção 7.5).

---

## 4. Cadastros

### 4.1 Cliente
- CNPJ/CPF único ("Documento já cadastrado.").
- Todo cliente novo nasce na unidade padrão (V-CORP); a Unidade não é escolhida na tela.
- Obrigatórios: Tipo e Origem de Indicação, Gestor de Negócios, Regime Tributário NFS-e e Regime Tributário de Análise.
- No PJ, a Brasil API preenche dados, CNAEs e sócios (QSA). O sócio cuja qualificação bate com a do responsável vira Responsável Legal.
- Sócio cadastrado à mão: CPF válido e, havendo data de nascimento, mínimo de 18 anos. O primeiro sócio é sempre Responsável Legal.
- A primeira conta bancária é sempre a principal.
- A linha do tempo do cliente (atividades) não é editada nem excluída. Tipos: log do sistema, Comentário e Pendência (severidade Baixa/Média/Alta; Pendente/Resolvido).

### 4.2 Gestor, Licenciado, Funcionário, Fornecedor
- **Licenciado:** vínculo com gestores, origem de indicação obrigatória, "% Comissão" própria (0 = usa o padrão) e opção de receber comissão por Valor Líquido ou Bruto.
- **Fornecedor:** não tem Unidade; Razão Social única para PJ; único cadastro em que o backend valida CPF/CNPJ.

### 4.3 Empresas (Unidades)
- Unidade Operacional × Não Operacional muda os campos obrigatórios e decide se aparece nos selects.
- Um responsável, um certificado digital ativo e uma conta padrão de cobrança por empresa.

---

## 5. Diagnóstico

### 5.1 Criação
- Serviços são escolhidos por grupo inteiro. Os grupos "DÉBITOS" e "M&A" ficam ocultos na criação.
- **Grupos no banco:** "Diagnóstico 360º" e "Reanálise Gás" estão habilitados; "Débitos" e "M&A" estão desabilitados.
- **Serviços habilitados:** 139, quase todos de Lucro Real (136 no Diagnóstico 360º e 1 na Reanálise Gás) e 2 do Simples Nacional. Nenhum serviço de Lucro Presumido ou de Produtor Rural | Tabelião está habilitado.
- **Serviços que já nascem fora de "Crédito Verde + Administrativa"** (e por isso levam o card ao jurídico se ficarem aptos): 14, entre eles PERSE, Sistema S (teto de 20 salários mínimos), TUST/TUSD na base do ICMS, exclusão do PIS/COFINS da própria base e PAT sem o teto.
- **Origens de indicação no banco:** tipos Assistente de Agendamento, Eventos, Próprio, Rede Social e V-Partner. Os formulários públicos de lead gravam sempre Eventos / CopaGás 2026.
- **Regimes Tributários de Análise:** Lucro Presumido, Lucro Real, Produtor Rural | Tabelião e Simples Nacional.
- Tipo de acesso: Habilitação e-CAC ou Certificado Digital (este exige senha e arquivo).
- Validade do acesso: a data precisa ser de pelo menos hoje + 25 dias.
- "Precisa de Planejamento Tributário" marcado na criação não pode ser desmarcado depois.

### 5.2 Para sair de Em Análise
- Análise da Empresa completa: período, faturamento médio mensal maior que zero e "Possui dívida ativa?".
- **Positivo** (ao menos um serviço apto): todo serviço apto com valor e ao menos uma Forma de Aproveitamento no grupo.
- **Negativo** (nenhum serviço apto): motivo com pelo menos 10 caracteres.

### 5.3 Quando o card vai ao Jurídico
Um card **positivo** vai obrigatoriamente ao jurídico se valer qualquer um destes:
1. faturamento médio mensal do cliente acima do "Faturamento de Corte (Jurídico)" de Configurações, hoje R$ 500.000,00;
2. algum serviço apto com Via diferente de Administrativa;
3. algum serviço apto com Classificação diferente de Crédito Verde;
4. Planejamento Tributário marcado.

Diagnóstico negativo nunca vai ao jurídico. O jurídico não declina nem devolve o card: a única saída é entregar ao Pré-contrato.

### 5.4 Declinar e Com Pendência
- **Declinar** exige motivo de pelo menos 10 caracteres. O operacional declina em Entrada, Baixa de Documentos ou Em Análise; o comercial, em Pré-contrato ou Em Negociação.
- Em Enviado para Assinatura não se declina: cancela-se a assinatura primeiro, e o card volta a Em Negociação.
- **Com Pendência:** o operacional estaciona o card com motivo e depois o retorna à etapa de origem.

### 5.5 Prazos dos cards
- O número no card são os dias desde a criação do diagnóstico.
- A cor (cinza, amarelo, vermelho) conta os dias na etapa atual, contra os prazos de Configuração do Sistema → Prazos dos Pipelines.

Prazos gravados no banco, em dias (amarelo / vermelho):

| Pipeline | Etapa | Amarelo | Vermelho |
|---|---|---|---|
| Comercial | Diagnóstico em Análise | 12 | 15 |
| Comercial | Pré-contrato | 12 | 15 |
| Comercial | Em Negociação | 15 | 20 |
| Comercial | Enviado para Assinatura | 7 | 10 |
| Comercial | Checklist dos Documentos | 3 | 5 |
| Comercial | Enviado para Execução | 99 | 100 |
| Comercial | Com Pendência | 5 | 7 |
| Comercial | Concluído | 90 | 180 |
| Comercial | Declinado | 99 | 100 |
| Operacional | Entrada | 5 | 10 |
| Operacional | Baixa de Documentos | 3 | 5 |
| Operacional | Em Análise | 10 | 20 |
| Operacional | Pré-contrato | 10 | 20 |
| Operacional | Controle Inicial | 15 | 30 |
| Operacional | Levantamento de Créditos | 30 | 60 |
| Operacional | Apresentação Cliente | 15 | 30 |
| Operacional | Com Pendência | 30 | 60 |
| Operacional | Realização do Pedido | 15 | 30 |
| Operacional | Controle do Pedido | 60 | 120 |
| Operacional | Declinado | 90 | 180 |
| Jurídico | Aguardando Jurídico | 2 | 5 |
| Jurídico | Em Análise Jurídico | 3 | 6 |

Em Configurações também está gravado "Prazo em dias para Entrega do Diagnóstico" = 7, que nenhuma regra do código usa.

---

## 6. Contrato e assinatura

### 6.1 Nascimento e comissões congeladas
Ao avançar de Pré-contrato para Em Negociação, os percentuais de comissão são fixados no serviço do contrato:
- **Gestor:** se o serviço tem V-Partner, 5% (padrão); senão, se o cliente é novo (nenhum contrato assinado), 15%; senão, se o serviço é "Despesas operacionais", 10%; senão, 5%.
- **V-Partner (licenciado):** o percentual da ficha, se maior que zero; senão 20% (padrão).

Os percentuais vêm de Configurações → Comissões e ficam congelados no serviço do contrato: mudar a configuração depois não altera contratos já nascidos. Fee padrão do contrato: 30%.

### 6.2 Gerar Contrato (modal)
- Interveniente(s): sócios do QSA, pelo menos um.
- Outorga conjugal para sócio casado ou em união estável: nome, CPF e e-mail do cônjuge.
- Testemunhas opcionais.
- **Fee contratual:** inteiro de 0 a 100. Se diferente do padrão de Parâmetros, exige aprovação de quem tem a permissão de aprovar fee; qualquer alteração derruba a aprovação.
- Sempre exigidos do cliente: e-mail válido, ao menos um Responsável Legal no QSA (com e-mail, 18 anos ou mais) e uma conta bancária principal. Se a conta usa chave PIX, a chave tem de ser o próprio CNPJ/CPF do cliente.
- **Documentos gerados:** sempre o Contrato de Prestação de Serviços. Cliente da V-CORP com algum serviço apto fora de "Crédito Verde + Administrativa" recebe também Contrato de Prestação de Serviços Advocatícios e Procuração.
- "Desfazer Geração" só antes do envio para assinatura.

### 6.3 Assinatura (D4Sign)
- O ERP envia um e-mail consolidado por pessoa.
- "Cancelar Assinatura" exige motivo de pelo menos 10 caracteres e permissão própria; cancela a pasta inteira e devolve o card a Em Negociação.
- Quando todos assinam: card vai a Checklist dos Documentos, o checklist é criado, os Serviços Jurídicos viram contas a receber, o gestor recebe e-mail e os PDFs assinados são anexados ao cliente.

### 6.4 Execução e controle
- Avançar do Checklist exige checklist sem pendência e Nome, E-mail e Telefone da contabilidade do cliente.
- Para entrar em Controle do Pedido é preciso ter pedido registrado, com serviço vinculado e tipo de controle.
- Saldo do crédito = crédito − saídas. Lançamento não é editado: exclui-se e relança-se. Lançamento já cobrado não pode ser excluído.
- Processo do Simples Nacional é atualizado pela Selic acumulada mais 1%.
- **e-CAC:** a Caixa Postal é lida por ação manual (SERPRO Integra Contador). Mensagem pendente de conciliação gera alerta no card em Controle do Pedido e trava a cobrança do cliente.
- **Robô ReceitanetBX:** uma ordem por CNPJ, reaproveitada por 7 dias. Estação sem contato há 10 minutos gera e-mail de aviso.

---

## 7. Financeiro

### 7.1 Origem das contas a receber
1. Cadastro manual ou recorrência.
2. Honorário inicial (hoje só para serviço do grupo chamado "Débitos").
3. Serviços Jurídicos, na assinatura do contrato.
4. **Honorário de êxito**, na tela Geração de Honorários: valor = lançamento de saída × fee do contrato ÷ 100. Um título por contrato × empresa emissora × conta de cobrança, parcelável de 2 a 12 vezes.

### 7.2 Vencimento do êxito
Dia 22. Se cair em fim de semana, passa para segunda. Se o dia 22 já passou, vence no próprio dia da geração. Feriados não são considerados.

### 7.3 Parcela e baixa
- O status é da parcela e é calculado pelas baixas: A Vencer, Vencido, Pago Parcial, Pago, Cancelado.
- Cancelamentos são sempre lógicos e com motivo (10 a 500 caracteres para parcela e baixa; 3 a 255 para boleto e pagamento bancário).

### 7.4 Cobrança
- **Boleto:** Bradesco ou BTG, pela conta bancária da parcela, com a geração de boleto ativada na conta. Boleto ativo trava valor, vencimento, forma de pagamento e conta da parcela.
- **E-mail de cobrança:** assunto "FATURAMENTO CRÉDITOS TRIBUTÁRIOS - cliente"; vai ao e-mail principal do cliente, com cópia para o gestor, Financeiro e Supervisão; anexa carta e boleto. Sai sozinho na geração e pode ser reenviado em Envio de Cobrança.
- **NFS-e:** emitida pelo PlugNotas, em lote, uma nota por parcela, pela Unidade do título. Nota ativa trava o valor e o cancelamento da parcela.
- **Recebimento:** manual (parcial até o saldo) ou automático quando o boleto é pago.

### 7.5 Comissão
- Comissão = honorário do serviço × percentual ÷ 100 × fração recebida (no máximo 1, para não comissionar juros).
- Beneficiários: Gestor e Licenciado do serviço do contrato.
- Toda baixa de recebimento gera a comissão como conta a pagar, com vencimento no dia 15 do mês seguinte à competência.
- Recebimento que gerou comissão não pode ser cancelado, nem a comissão.

### 7.6 Contas a pagar e pagamento bancário
- Um recebedor por título: fornecedor, cliente, gestor, funcionário ou licenciado.
- Pagamento por boleto, PIX ou TED pede um código de 6 dígitos enviado ao e-mail do usuário logado (5 tentativas).
- Bradesco liquida na hora; BTG aguarda aprovação no banco.
- Fatura de cartão: o PDF é lido por IA e cada lançamento vira um título já quitado.

### 7.7 Extratos
- Aba Contas Bancárias: uma linha por baixa, com saldo acumulado e marcação manual de "conciliado", que bloqueia cancelar a baixa.
- Aba Pagadores e Recebedores: uma linha por parcela.

---

## 8. Acessos no ERP

- Login por e-mail e senha, com código de 6 dígitos por e-mail em todo login: vale 2 minutos, 5 tentativas, reenvio após 60 segundos. A sessão dura 2 dias.
- Cada usuário pertence a um único grupo. As permissões são por módulo e ação: Visualizar, Criar, Editar, Deletar, Cancelar e Consultar.
- **Cancelar é permissão própria**, diferente de editar e de excluir (boleto, NFS-e, pagamento, declinar diagnóstico ou contrato).
- **Carteira Restrita:** o usuário só vê clientes, licenciados e cards do gestor vinculado ao seu usuário. Restrito sem gestor vinculado não vê nada.
- Permissões especiais: trocar o gestor de um card (não vale em Concluído e Declinado), editar Classificação, editar Via de Recuperação, aprovar fee, editar comissões.

## 8.1 Painel da V-CORP (resumo)

- Intranet + cursos para as empresas V-TAX, V-BANKING, V-BUSINESS, V-CORP e V-TECH, e para os parceiros (V-PARTNER).
- Quem não tem acesso interno é tratado como V-Partner e só vê conteúdo da empresa V-PARTNER.
- Login com código de 6 dígitos por e-mail (2 minutos, 5 tentativas).
- Central de Chamados: abertura por widget, e-mail ou WhatsApp, sem tipo. O atendente classifica ao iniciar (Bug, Dúvida, Solicitação, Melhoria, Acesso). Só o responsável altera o chamado em atendimento. Fluxo Novo → Em Andamento → Concluído, com Pausado.
- Certificado de curso: liberado quando todas as aulas são concluídas; a data é a da conclusão.
- O README ainda descreve a abertura pelo WhatsApp com a etapa "tipo" e o campo de observações internas, que já mudaram.

---

## 9. O que continua em aberto

### 9.1 Diagnóstico negativo: o código já bloqueia o avanço

O Inácio relatou que hoje o comercial consegue avançar um card negativo de Pré-contrato para Em Negociação. No código que está na branch `main` dos dois repositórios (último merge em 06/11/2026), isso já está bloqueado:
- o backend recusa com "O diagnóstico deste grupo é negativo: não há serviço a contratar. O card permanece em Pré-contrato…" (alteração de 22/09/2026);
- a tela só mostra o botão "Avançar" em Pré-contrato para card que não é negativo.

Se o avanço ainda acontece no ambiente em uso, as hipóteses são: o ambiente está numa versão anterior a essa alteração, ou o card não é classificado como negativo pelo sistema (negativo = tem serviços e nenhum está marcado como apto). Falta confirmar com um caso real.

Resta um caminho parecido no código: o botão "Concluir" em Em Negociação, para card que ficou negativo depois de já estar em negociação.

### 9.2 Regras de negócio ainda sem resposta
1. **Alçada de pagamento bancário:** além das duas contas, o pagamento precisa da aprovação de uma segunda pessoa? O código não impõe; basta o código de 6 dígitos enviado ao e-mail de quem está logado.
2. **Multa, juros e desconto:** não entram no saldo e não há cálculo por atraso. Existe cobrança de encargos por atraso?
3. **Pagamento a menor por boleto:** o boleto fica como pago e o código impede emitir novo boleto do saldo. Como se cobra o restante?
4. **Status da PER/DCOMP:** o catálogo tem "Em Análise", "Análise Concluída" e "PER Deferido", mas o status não muda depois de gravado. Quem atualiza?
5. **Honorário inicial só para o grupo "Débitos":** o grupo está desabilitado no banco. Essa cobrança ainda existe?
6. **Validade do acesso ao e-CAC:** a regra é 25 ou 30 dias? A validação usa 25 e a mensagem diz 30.
7. **Indicador:** o papel existe em recibos e pagamentos, mas o cadastro não o preenche. Ainda existe comissão de indicador?
8. **Recibos de comissão:** o recibo só agrupa pagamentos em plano de contas marcado como comissão, e no banco **nenhum plano de contas está marcado assim**. O plano padrão é "1.3 Receitas Valor Fiscal". Os recibos estão em uso?
9. **Saldo de crédito negativo:** é permitido de propósito?
10. **Documentos jurídicos só para clientes V-CORP** e a contratada advocatícia fixa no código: continuam valendo?
11. **"Impostos nas Comissões" = 17,59%** em Configurações: ainda é usado, e como?
12. **Motivos de cancelamento financeiro e Situação Jurídica do contrato:** os dois catálogos estão vazios no banco. São usados?
13. **Baixa errada com comissão e desfazer cobrança de êxito:** defeitos reconhecidos, sem procedimento definido.

### 9.3 Catálogos do banco que valem como referência
- **Checklist dos documentos do contrato:** Contrato Social Atualizado (obrigatório), Documento de Identidade do Responsável Legal (obrigatório), Renovar acesso ao e-CAC por 60 meses (obrigatório), Contrato de Aluguel do Estabelecimento (pode ser "não se aplica"), Relatório de Ativos Imobilizados (pode ser "não se aplica").
- **Formas de pagamento:** Boleto, PIX, TED, Depósito em conta, Cartão, Débito em conta. Padrão das cobranças: Boleto. Padrão das comissões de gestor e de V-Partner: TED.
- **Compensação Mensal:** INSS; INSS e PIS e COFINS; IRPJ - CSLL; PIS e COFINS.
- **Serviços Jurídicos:** 16 itens, entre eles Planejamento Tributário, Ações judiciais, Parecer jurídico, Transação tributária e parcelamentos, Contencioso administrativo, Due diligence tributária e Alteração de CAPAG.
- **Motivos de negativa cadastrados** (o fluxo usa texto livre): empresa sem potencial de recuperação; empresa já realiza segregação permitida; empresa sem movimentação no Simples Nacional; empresa essencialmente de serviço ou fora do segmento, que não comercializa produtos monofásicos; empresa essencialmente de indústria, sem direito a segregação.
- **Grupos de usuários:** Administrador Master, Analista de Operações, Assistente Comercial, Colaborador Administrativo, Colaborador Auditoria, Colaborador Jurídico, Colaborador Pré Venda, Gestor de Negócios, Head Administrativo, Head Auditoria, Head Comercial, Head Jurídico.

### 9.4 Divergências entre backend e tela (parecem defeitos)
- Código de confirmação de pagamento: o backend vale 10 minutos, a tela mostra 5.
- Link de redefinição de senha: o código aplica 5 horas, o e-mail diz 48.
- A confirmação do envio ao jurídico ainda diz "tem serviço de Via Judicial", embora a regra tenha quatro critérios.
- O e-mail de cobrança afirma "protesto automático a partir do 5º dia", mas o protesto depende do cadastro da conta.
- Status da NFS-e gravado pelo webhook (`CONCLUIDO`, `REJEITADO`) difere do gravado pela sincronização (`AUTORIZADO`, `ERRO`).
- Na aba Aditivos, a coluna "Status Assinatura" nunca conclui.
- "Enviado para Execução" nunca é gravado como etapa: o card vai direto a Controle Inicial.

### 9.5 Achados de segurança (leitura de código, não testados)
- O login não consulta o status do usuário: um usuário inativo talvez consiga entrar.
- A chave da API pública está no código do formulário público de lead, e um lead com CNPJ já cadastrado altera e-mail e celular do cliente e o reativa, sem login.
- A rota do webhook da D4Sign não tem autenticação.
- O token de redefinição de senha não é invalidado depois do uso.

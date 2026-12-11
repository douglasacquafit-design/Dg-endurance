# 💜 Nossas Finanças — controle financeiro do casal

App para celular (PWA): instala na tela inicial como um app comum, abre sem internet
e sincroniza os dois celulares por uma planilha do Google (de graça).

**O que ele faz**
- Lança um gasto ou uma entrada em 3 toques (valor → categoria → salvar)
- **Contas do mês:** cadastre contas 📌 fixas (aluguel, prestações, convênio) e 🔁 mensais de valor variável (faturas, luz). Elas aparecem todo mês como "a pagar", com aviso de vencimento e atraso; um toque no ✓ marca como paga. O saldo mostra quanto vai sobrar no fim do mês depois das contas. Assinaturas cobradas no cartão ficam numa lista à parte e não somam nos gastos, porque já estão dentro da fatura. Cada conta pode ter um mês final ("repetir até").
- **Rendas fixas e variáveis:** marque uma entrada como 📌 fixa (salário, aluguel recebido…) e ela se repete sozinha todo mês; 🎲 variáveis (freelas, extras) são lançadas quando acontecem. A tela inicial mostra quanto entrou de cada tipo e o relatório diz se a renda fixa sozinha cobre os gastos
- Mostra o saldo do mês, as entradas, os gastos e uma barra de orçamento que muda de cor ao chegar em 80% e ao passar de 100%
- Mostra quanto cada um pagou e **quem deve quanto para quem** (os gastos "do casal" são divididos meio a meio)
- Relatório com gráfico por categoria e comparação dos últimos 6 meses
- Lista por dia, com filtros (gastos, entradas, por pessoa) e busca
- Atalhos: segure o ícone do app → "Novo gasto", "Nova entrada" ou "Relatório"
- **Widget de tela inicial** com o saldo, o orçamento e o acerto do mês
- Backup: exportar e importar em JSON

---

## 1. Publicar o app (uma vez só)

O app é só um conjunto de arquivos (`index.html`, `app.js`, `styles.css`…). Para instalar no celular, ele precisa de um endereço https. Opção mais fácil:

- **Netlify Drop** (grátis, sem programar): acesse app.netlify.com/drop e arraste a pasta `financas-casal`. Você recebe um link do tipo `https://nome.netlify.app`.
- Ou **GitHub Pages**: Settings → Pages → publicar a pasta (pode exigir repositório público ou um plano pago).

## 2. Instalar no celular

- **iPhone (Safari):** abra o link → botão Compartilhar → **Adicionar à Tela de Início**.
- **Android (Chrome):** abra o link → menu ⋮ → **Instalar app** (ou "Adicionar à tela inicial").

Na primeira vez, o app abre em **Ajustes**: coloque os nomes, o orçamento mensal e quem usa aquele celular.

## 3. Sincronizar os dois celulares (Google Planilhas)

1. Abra **script.google.com** → **Novo projeto** (ou, numa planilha, **Extensões → Apps Script**).
2. Apague o conteúdo e cole o arquivo [`apps-script/Code.gs`](apps-script/Code.gs). Num projeto avulso, ele cria sozinho a planilha "Finanças do casal (app)" no seu Drive no primeiro uso.
3. Troque `troque-esta-chave` por uma senha só de vocês e salve.
4. **Implantar → Nova implantação → tipo "App da Web"**
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
   - Autorize quando o Google pedir (Avançado → Acessar).
5. Copie a URL que termina em `/exec`.
6. No app, nos **dois celulares**: Ajustes → cole a URL e a chave → Salvar.

O app sincroniza sozinho ao abrir, ao lançar algo e a cada minuto. Sem internet, os lançamentos ficam marcados como "● não sincronizado" e são enviados quando a conexão voltar. Os lançamentos também ficam visíveis na planilha.

> **Atualização (contas do mês, rendas fixas e variáveis):** quem já tinha a planilha deve colar o `Code.gs` novo inteiro (mantendo a sua `CHAVE`) e publicar uma nova versão, como explicado abaixo. A partir desta versão as colunas se ajustam sozinhas a campos novos.

> Se você mudar o código do Apps Script, use **Implantar → Gerenciar implantações → Editar → Nova versão** para manter a mesma URL.

## 4. Widget na tela inicial 📱

### iPhone — widget de verdade, com o app gratuito **Scriptable**
1. Instale o **Scriptable** pela App Store.
2. Crie um script novo, cole o arquivo [`widget/iphone-scriptable.js`](widget/iphone-scriptable.js) e preencha no topo a URL, a chave, o orçamento, os nomes e o link do app.
3. Na tela inicial, segure → **+** → Scriptable → escolha o tamanho → toque no widget → *Script*: escolha o seu script.
   - **Pequeno:** mostra o saldo e o orçamento; ao tocar, abre direto o "novo gasto".
   - **Médio:** mostra o saldo, as entradas, os gastos, o orçamento e o acerto do casal.
   - **Grande:** mostra o mesmo que o médio, mais os últimos lançamentos.

### Android
- **Atalhos rápidos (já incluídos):** segure o ícone do app → arraste "Novo gasto" para a tela inicial. Isso cria um botão de um toque para lançar.
- **Widget com o saldo:** instale o **KWGT** (Play Store), crie um widget e, em um campo de texto, use a fórmula:
  ```
  $wg("https://script.google.com/macros/s/SUA_URL/exec?resumo=1&chave=SUA_CHAVE&orcamento=5000", json, .saldo)$
  ```
  Troque `.saldo` por `.gastos`, `.receitas`, `.restante`, `.usoPct` ou `.acerto` para mostrar outros números. Configure o toque para abrir o app.

### Dados que o widget recebe (`?resumo=1`)
`saldo`, `receitas`, `rendaFixa`, `rendaVariavel`, `gastos`, `pagoA`, `pagoB`, `acerto` (positivo = a pessoa 2 deve à pessoa 1), `orcamento`, `restante`, `usoPct`, `cats` e `ultimos`.

---

## Privacidade
- Sem sincronização, os dados ficam só no navegador do celular.
- Com sincronização, os dados ficam na **sua** planilha do Google. A URL e a chave funcionam como senha: não as compartilhe.

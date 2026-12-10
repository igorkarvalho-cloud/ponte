# Planilha de acompanhamento dos alunos

O app manda para esta planilha quem criou perfil, quando entrou e quanto já estudou.

## Passo a passo (uma vez só, ~10 minutos, de preferência no computador)

1. Abra **sheets.new** no navegador (logado na sua conta Google). Uma planilha nova abre.
   Dê o nome **Ponte · Alunos**.
2. Menu **Extensões → Apps Script**. Abre uma aba com um arquivo `Código.gs`.
3. Apague tudo que estiver lá e cole o conteúdo do arquivo **`planilha/Codigo.gs`** deste repositório.
   Clique no disquete 💾 (Salvar).
4. Na barra de cima, escolha a função **`configurar`** e clique em **▶ Executar**.
   - O Google vai pedir permissão: **Revisar permissões → escolha sua conta → Avançado →
     Acessar Ponte (não seguro) → Permitir**. (Aparece "não seguro" porque o script é seu e não
     foi verificado pelo Google; é normal.)
   - Volte para a planilha: as abas **Alunos** e **Acessos** foram criadas.
5. No Apps Script, clique em **Implantar → Nova implantação**.
   - Engrenagem ⚙️ → tipo **App da Web**.
   - **Executar como:** Eu
   - **Quem pode acessar:** Qualquer pessoa
   - **Implantar** → copie o **URL do app da Web** (termina em `/exec`).
6. Mande esse URL para o Claude (ou cole em `js/config.js`, dentro das aspas de `PLANILHA_URL`).

Pronto. A partir daí, cada vez que alguém abrir o app aparece na planilha.

## O que aparece

**Aba Alunos** (uma linha por pessoa)

| Coluna | O que é |
|---|---|
| Nome · Aprendendo · Cadastro | quem é, qual idioma estuda, quando criou o perfil |
| Último acesso | dia e hora da última vez que abriu o app |
| Acessou hoje? | caixinha ☑ marcada (verde) se entrou hoje |
| Dias sem entrar | fica **vermelho** quando passa de 3 dias |
| Dias de estudo · Verbos · Base | progresso no curso |
| Total de acessos | quantos dias diferentes a pessoa entrou |

**Aba Acessos**: o histórico, uma linha por entrada (data e hora, nome, evento, progresso).

Dica: no celular, use o app **Google Sheets** para ver a planilha.

## Segurança

- O app manda só: um código do perfil, o primeiro nome, o idioma e números de progresso.
- O script limita o tamanho dos textos e bloqueia textos que começam com `=`, `+`, `-` ou `@`
  (evita que alguém injete fórmulas na planilha).
- O URL do app da Web aceita envios de qualquer pessoa que o conheça. Se aparecer lixo na
  planilha, faça uma **nova implantação** (gera outro URL) e atualize o `js/config.js`.
- **Antes de divulgar ao público:** colocar na tela de entrada o aviso de que esses dados são
  enviados ao criador (transparência / LGPD).

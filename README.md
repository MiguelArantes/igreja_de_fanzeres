# Site da Paróquia do Divino Salvador de Fânzeres

Primeira proposta de site, preparada para correr localmente e ser alojada num servidor com Node.js.

## Pré-visualização pública

O código deste projeto é público em [github.com/MiguelArantes/igreja_de_fanzeres](https://github.com/MiguelArantes/igreja_de_fanzeres). Após a primeira publicação pelo GitHub Pages, a versão partilhável ficará disponível em [miguelarantes.github.io/igreja_de_fanzeres](https://miguelarantes.github.io/igreja_de_fanzeres/).

O workflow gera uma versão estática a partir dos conteúdos públicos. O admin e o servidor Node não são enviados para o site publicado, porque o GitHub Pages serve páginas estáticas. Para editar conteúdos no admin, usa a versão local ou um alojamento Node.

## Iniciar no computador

1. Instala o Node.js 18 ou superior, se ainda não estiver instalado.
2. Executa `start-local.cmd` ou, numa janela de comandos dentro desta pasta, `node server.js`.
3. Abre [http://localhost:3000](http://localhost:3000).
4. Para editar, abre [http://localhost:3000/admin](http://localhost:3000/admin). Na primeira visita, cria o acesso principal com email e palavra-passe de pelo menos 12 caracteres.

O site não precisa de uma base de dados nem de instalar pacotes. O conteúdo é guardado em `data/site.json`; fotografias carregadas pela área de gestão ficam em `uploads/`. Os acessos administrativos ficam em `data/admin.json`, com palavras-passe guardadas como hashes. Na área de gestão, o separador **Acessos** permite associar um email à conta principal, criar acessos individuais e removê-los. Um endereço Gmail pode ser usado como nome de utilizador com uma palavra-passe própria do site. O início de sessão único da Google ainda requer credenciais OAuth e o endereço final do site.

## O que veio dos slides

Os slides serviram de mapa para as páginas e secções: Paróquia; Pastoral Litúrgica; Pastoral Profética e Catequética; Pastoral Caritativa; Galeria; Contactos; e ligações externas. As áreas principais estão no menu e nos cartões da página inicial; dentro de cada página, caixas visíveis permitem escolher a secção. Os itens aparecem como secções editáveis, não como afirmações de que horários, nomes, documentos ou atividades estejam confirmados.

O texto `[nome da página + fundo + logotipo]` foi tratado como indicação de composição visual. O site usa uma marca tipográfica provisória e deixa a imagem principal editável para receber o logótipo e fotografias da Paróquia.

## Informação provisória e fotografia

O aviso de pré-visualização está ativo. A morada, o telefone e o email apresentados vieram de diretórios públicos e estão assinalados para confirmação. Os horários estão como “A confirmar”; não foram inventadas horas de missa. O nome e o contacto do pároco ficaram em branco enquanto se confirma a informação atual.

A imagem inicial é um desenho abstrato original, inspirado em formas de uma igreja, criado para esta proposta e guardado em `public/assets/igreja-fanzeres-ilustracao.png`. Pode ser substituída pela fotografia da Paróquia na área de gestão. Para imagens novas, essa área também permite registar o autor e a licença ou origem.

O cabeçalho mantém ligações diretas às páginas principais e inclui pesquisa. Dentro de cada página, as secções aparecem como separadores visíveis. A área de gestão usa o mesmo padrão para escolher páginas e mantém os conteúdos organizados em cartões de edição. As ligações úteis incluem os recursos já indicados nos slides e os recursos adicionais da referência de Alfragide; o Patriarcado de Lisboa não foi incluído porque a Paróquia fica no distrito do Porto.

## Alojamento online

Este projeto usa apenas funcionalidades incluídas no Node.js. Num alojamento compatível:

1. Copia a pasta do projeto para o servidor.
2. Usa Node.js 18 ou superior e inicia com `node server.js` ou `npm start`.
3. Configura `HOST=0.0.0.0`, a porta disponibilizada pelo alojamento e `COOKIE_SECURE=true` num ficheiro `.env` ou nas variáveis do servidor.
4. Coloca o site atrás de HTTPS e mantém `data/` e `uploads/` num armazenamento persistente com permissões de escrita para o processo Node.
5. Faz cópias de segurança de `data/site.json`, `data/admin.json` e `uploads/`.

O endereço atual não está fixo no código: depois de existir um domínio, bastará configurar DNS e HTTPS no alojamento. A área de gestão já usa caminhos relativos, por isso funciona no endereço local e no domínio final.

## Pontos a confirmar com a Paróquia

- Horários de missas por igreja e os horários de atendimento da secretaria.
- Contactos oficiais e nome/contacto do pároco.
- Logótipo, fotografias e respetivos créditos.
- Quais documentos devem estar disponíveis para Batismos e Matrimónios.
- Próximos avisos, atividades e eventos a apresentar na página inicial.
- Se os nomes das capelas, grupos e comissões nos slides continuam atuais.
- Se deve haver formulários de contacto ou apenas email e telefone.

## Estrutura

- `server.js`: servidor local, área de administração, sessão e carregamento de imagens.
- `public/`: site público, estilos, navegação e área de gestão.
- `data/site.json`: conteúdos editáveis do site.
- `data/admin.json`: criado no primeiro acesso à administração.
- `uploads/`: fotografias carregadas pela administração.
- `.env.example`: exemplo de configuração para alojamento.

# Foxy IA em segundo plano

Faz parte do APK FoxyCord 0.5.3. Abra **Foxy IA em segundo plano** na lista de aplicativos do Android. Use o token de um bot oficial, habilite **Message Content Intent** no Portal do Discord e convide o bot para o servidor com permissão de ver canais, ler histórico e enviar mensagens. Permita **Adicionar reações** se for usar essa opção. Informe a sua chave NVIDIA NIM, selecione **Global** ou indique os IDs dos canais e toque em **Salvar e ligar**.

O modo global inclui os canais de servidor visíveis ao bot. Se preferir controlar o acesso por canal, configure as permissões do bot no Discord ou informe os IDs no app. O bot responde quando alguém escreve “Foxy”, menciona o bot ou responde diretamente a uma mensagem dele. A fila atende em ordem e aceita até 48 pedidos pendentes. O modo de reações escolhe até dois emojis dos conjuntos do FoxyCord.

O contexto recente e a pesquisa são opcionais. O contexto só envia à NVIDIA até seis mensagens anteriores do canal. A Wikipédia em português recebe uma consulta extraída da pergunta para procurar artigos. A resposta pode incluir links para as fontes encontradas. As credenciais ficam criptografadas no armazenamento do FoxyCord com uma chave protegida pelo Android Keystore. Use o bot somente com autorização nos canais escolhidos.

A notificação mostra o estado e permite parar o serviço. Ele foi projetado para continuar após sair da tela do Discord. O Android pode interrompê-lo se o usuário forçar a parada, reiniciar o telefone ou aplicar restrições de bateria. O app precisa de internet. Se o modo automático anterior estiver ativo nos mesmos canais, você pode desligá-lo na central do FoxyCord para evitar duplicidade.

## Montagem local

Compile as fontes de `src` para Java 8 com a plataforma Android 36, Java-WebSocket 1.6.0 e SLF4J API 2.0.16. Gere o DEX com D8, usando API mínima 24 e incluindo os jars Java-WebSocket e SLF4J. Compile o manifesto adicional com AAPT2. Execute `python3 merge-apk.py BASE.apk FRAGMENT.apk classes.dex OUTPUT.apk --plugins ../dist` a partir desta pasta. Alinhe o resultado com zipalign e assine com a identidade da distribuição anterior.

O cenário de `tests` usa respostas simuladas com org.json e testa a fila, o reply, a filtragem, a consulta e as reações no JVM. Java-WebSocket e SLF4J usam licença MIT.

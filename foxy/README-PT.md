# FoxyCord 0.6.3 Alpha — Android ARM64

Fork experimental do Sunbird fornecido pelo usuário, com licença EUPL-1.2 e créditos originais preservados. Não é um APK pronto. O núcleo Rust e os componentes compartilhados do upstream permanecem no workspace. Os seis módulos Foxy são destinados a Android ARM64.

## Instalar após compilar

A compilação inclui os seis plugins no APK (`--plugin`). Em uma instalação nova eles não têm mais `@enabled false`; a ativação e o consentimento de permissões continuam sujeitos ao gerenciador do FoxyCord. Cópias instaladas manualmente prevalecem sobre a versão incorporada no APK. Nenhum Termux, servidor local, token de voz, Python, FFmpeg ou assinatura de serviço externo é necessário para a conversão WAV incorporada. Não instale os plugins isoladamente sobre o Sunbird original esperando o seletor/compartilhamento Foxy: esses dois métodos exigem o novo runtime Rust.

## Voz e áudio

Abra Foxy Audio nas configurações de plugins e escolha Selecionar arquivo de áudio, ou digite `/foxyvoice` no campo de mensagem. Também é possível pressionar uma mensagem que contém um WAV e escolher Modificar voz. Selecione um perfil, confirme o processamento e, ao terminar, selecione Compartilhar arquivo. O sistema prepara um WAV e solicita a tela de compartilhamento do Android; não envia nada ao canal automaticamente. Para anexos, o download é do CDN Discord, sem credenciais de IA.

- Grave (-5 semitons), Aguda (+5), Rádio (filtro de banda e saturação), Robótica (modulação), Estúdio (compressão dinâmica), Eco (atrasos) e Personalizada (-12 a +12 semitons).
- DSP próprio escrito em TypeScript e executado pelo QuickJS embutido no núcleo Rust. Não há IA de voz, modelo local ou serviço HTTP. O processamento de tom usa duas janelas granulares com crossfade e preserva a duração aproximadamente; é um algoritmo básico e pode produzir artefatos audíveis.
- Limites: WAV PCM de 16 bits, mono/estéreo, 8–48 kHz, até 30 segundos, 12 MiB. Rejeita arquivos truncados ou inválidos. MP3, M4A, OGG/Opus e o microfone de chamadas ao vivo não são aceitos nesta versão.
- A extensão Rust Android fornece `foxyPickWav` e `foxyShareWav` apenas para o módulo `foxy-audio`. O seletor usa o host MediaPicker; o compartilhamento usa FileProvider e Intent ACTION_SEND. O arquivo gerado fica em armazenamento privado, e arquivos gerados há mais de um dia são removidos na próxima exportação. O usuário pode escolher o destino no Android. O compartilhamento não foi testado em aparelho.
- A análise WAV informa duração, taxa, canais, pico, RMS e clipping.

## Aparência e outros módulos

Digite uma pergunta ou um rascunho na caixa de mensagem, toque na estrela e selecione **Usar IA no chat**. As ações também estão no menu **Assistente Foxy** ao pressionar uma mensagem. A resposta aparece num painel sobre o chat. Você pode copiá-la ou colocá-la no rascunho para revisar e enviar. O app só substitui o rascunho se o texto e a conversa continuarem iguais. Em **Configurações → FoxyCord → Atalhos Foxy**, configure NVIDIA, respostas automáticas, reações, paleta e áudio. Os comandos digitados continuam disponíveis e as sugestões do FoxyCord ficam fora da lista do Discord.

Em **Trocar paleta**, escolha **Aurora** para aplicar o visual em índigo e ciano, com uma versão clara que acompanha o tema do Discord. Selecione **Original** para restaurar as cores do Discord. Em **Configurar NVIDIA**, cole a chave no campo mascarado e toque em **Salvar chave**. O modelo recomendado é o NVIDIA Nemotron 3.5 Bolt. Em **Escolher modelo**, você também encontra Lightning e Nano Omni. **Testar conexão** pede confirmação para testar até três modelos com a palavra «Olá» e salva uma alternativa apenas se ela retornar texto.

NVIDIA é a única provedora de IA de texto e transcrição nos módulos Foxy. Chave e modelo são configuráveis; a chave é mascarada, mas não usa Android Keystore. O envio à NVIDIA exige confirmação; a transcrição experimental continua aceitando WAV/MP3 até 130 kB e usa o NVIDIA Nemotron Nano Omni e depende da cota da NVIDIA. Não foi testada com uma chave real. Não há Groq, IA offline, geração de voz ou Effects nos módulos Foxy.

Desempenho: ajustes reversíveis de vibração e interface compacta, sem promessa de FPS ou RAM. Mídia: inspeção de anexos e cópia de links. Segurança: análise heurística de links. Catálogo local: os plugins vêm no APK; gerenciamento pelo FoxyCord. Atualizações: verificador de assinatura e SHA-256 externo para quem distribui releases; não há servidor Foxy ou atualizador automático. **Não aplique atualização do loader original do Sunbird nem atualização que reconstrua o APK com loader original**, pois perderia a extensão nativa Foxy. Compile uma nova release Foxy compatível. Ferramentas auxiliares de mídia, ADB e release em `foxy/tools` são opcionais para desenvolvedores; não são requisito do modificador de voz. Editores de vídeo/imagem e processamento em chamada não estão implementados no app.

## Alternativas abertas estudadas (não incorporadas nesta release)

- SoundTouch (LGPL-2.1), https://www.surina.net/soundtouch/ — pitch e tempo independentes; exemplos e bindings Android: https://github.com/hipxel/soundtouch-android. Candidato para maior qualidade nativa e latência menor. Verificar licença e distribuir fontes/relinking quando aplicável.
- Android VoiceChanger, https://github.com/neboyang/VoiceChanger — referência para AudioRecord, SoundTouch, JNI e exportação de áudio. Não foi copiado nem compilado.
- Android MediaCodec / MediaExtractor, https://developer.android.com/media/platform/supported-formats — alternativa para decodificar os formatos suportados pelo sistema sem instalar FFmpeg.
- Rubber Band, https://github.com/breakfastquay/rubberband — alternativa GPL ou comercial, com requisitos de licença que precisam ser avaliados antes de incorporar.

## Aparência e cartão de atividade

Em **Aparência → Escolher paleta**, use **Foxy Âmbar** ou **Foxy Neblina**. Abra **Atividade no perfil** na central Foxy para editar tipo, nome, detalhes, estado, contagem de tempo, capa, ícone e link. Toque em Escolher capa ou Escolher ícone e selecione um JPG, PNG ou WebP de até 4 MiB nos arquivos do Android. As fotos ficam no armazenamento local. A prévia abaixo do formulário acompanha o rascunho. Toque em **Salvar atividade** para aplicar todas as mudanças juntas. Links antigos continuam aparecendo até você trocar ou remover a imagem. Ative o cartão e abra a aba Foxy do seu próprio perfil. O cartão é local. A capa e o ícone aparecem no cartão.

### Publicar pelo Kizzy

Em **Atividade no perfil**, ficam os controles de tipo, nome, descrição e horários. **Escolher início** e **Escolher término** abrem o calendário e o seletor de horas do Android. As páginas **Imagens**, **Botões e links** e **Mais opções** compartilham o mesmo rascunho até você tocar em **Salvar atividade**. O horário usa o fuso definido no aparelho. **Importar configuração JSON** abre um arquivo do Kizzy no rascunho. **Exportar configuração JSON** compartilha o arquivo pelo Android. Carregue o arquivo no Kizzy em **Custom RPC → Load configuration** e inicie o Rich Presence por lá. Para publicar fotos selecionadas localmente no FoxyCord, escolha as mesmas imagens no Kizzy. O FoxyCord também aceita URLs HTTPS públicas no arquivo de configuração.

## Reações Foxy

Pressione uma mensagem, selecione **Reações Foxy** e escolha um dos oito conjuntos prontos, um conjunto pessoal ou as reações que já estão na mensagem. O app mostra as reações que vai adicionar antes de pedir confirmação.

Em **Configurar reações**, salve três conjuntos, escolher o máximo por aplicação, ajustar o intervalo e embaralhar a ordem. Aceita emojis comuns e códigos personalizados do Discord, como `<:nome:123456>`. Toque em **Parar aplicação de reações** para interromper um conjunto. O comando opcional `/foxyreact parar` faz a mesma coisa. Reações já enviadas ficam na mensagem. A aplicação também para ao receber um limite do Discord.

## Respostas automáticas

Abra **Respostas automáticas** e toque em **Ligar modo global** para os canais e DMs que a conta ativa recebe. Para ativar só a conversa atual, abra o mesmo painel pela estrela ao lado da caixa de mensagem e toque em **Ligar neste chat**. Uma nova mensagem que chama Foxy ou responde diretamente a uma mensagem da conta ativa entra na fila. O FoxyCord publica a resposta pela conta ativa, vinculada à mensagem original. Você pode ativar a menção ao autor e autorizar o contexto recente do canal com trechos de até 10 mensagens e os nomes de quem as escreveu. Em **Inteligência artificial → Editar prompt da IA**, ajuste o estilo do assistente e das respostas automáticas.

Com o modo global ou o chat ativado, responda a uma mensagem digitando, por exemplo, “Foxy, responde isso pra mim”. Quando você faz o pedido pela própria conta, a Foxy publica o texto como reply à mensagem citada. A IA pode usar até três mensagens da cadeia do mesmo chat, da mais próxima à mais antiga. O histórico geral de até dez mensagens continua opcional.

Em **Participação espontânea**, toque em **Ligar respostas espontâneas** no canal em que deseja ativar o recurso. A Foxy pode responder a perguntas sem convite, com identificação e intervalo mínimo de dez minutos entre tentativas nesse canal. Esse recurso funciona em canais de servidor.

Em **Reagir à mensagem**, escolha um emoji fixo, **Escolher pelo contexto** ou **Só reagir, sem resposta escrita**. Com **Ligar reações neste chat**, a Foxy também pode reagir a risadas, agradecimentos e comemorações quando ninguém chamar por ela. Esse ajuste é por conversa e usa a mensagem no aparelho. As respostas podem ter até 48 pedidos na fila. O modo integrado depende de o FoxyCord estar conectado e receber as mensagens.

O modo automático começa desligado. Use em conversas onde os participantes concordem e as regras permitam. A automação de contas pessoais pode contrariar as regras do Discord.

## Lembretes de bump

Pressione um aviso do Brix ou de outro bot de lembretes que contenha `/bump` e selecione **Lembrete de bump**. Quando esse bot enviar outro aviso no mesmo canal enquanto o FoxyCord estiver conectado, toque no alerta do FoxyCord para copiar o comando. Execute o comando no próprio Discord. Você pode desligar o lembrete em **Configurações → FoxyCord → Ferramentas Foxy → Lembretes de bump**.

## Catálogo Sunbird

Abra **Configurações › FoxyCord › Catálogo Sunbird** para instalar plugins adicionais. O APK local 0.6.0 inclui 47 arquivos do catálogo Android, da versão oficial `2026.12.10.1147-771cf46b9`. Você escolhe quais instalar. Plugins já instalados e suas configurações continuam no armazenamento do app ao atualizar com a mesma assinatura.

Para preparar a lista offline em outra compilação local, execute `python3 foxy/tools/fetch-catalog.py /tmp/foxy-catalog` e exporte `FOXY_CATALOG_DIR=/tmp/foxy-catalog` antes de compilar o loader. Sem essa variável, o app consulta a lista oficial on-line.

## Compilar pelo GitHub Actions

Siga [GITHUB-PT.md](GITHUB-PT.md). O workflow verifica o manifesto, certificados, integridade e compatibilidade antes de empacotar e assinar o APK. A assinatura descartável é somente para testes; configure uma chave privada persistente para atualizações futuras.

## Compilar no computador (Linux)

Requer Rust, cargo-ndk, Android SDK/NDK, Node/TypeScript e APKs/splits Phoenix ARM64 compatíveis obtidos legitimamente. A versão depende das interfaces do Phoenix. Use o fluxo do upstream e:

```sh
npm install -g typescript
bash foxy/build-android.sh base.apk config.arm64_v8a.apk config.xxhdpi.apk config.en.apk
```

Para uma compilação completa com o calendário nativo, use o fluxo de `foxy/ci-apk.sh` em [GITHUB-PT.md](GITHUB-PT.md). O script local acima monta o APK base com o loader e os plugins. O script usa a chave de teste upstream, não uma chave de release privada. Não distribua sem revisar licenças e assinatura; cliente modificado pode violar termos do Discord. Não há garantia de login ou compatibilidade. A instalação, o FileProvider, a aparência, as chamadas e a API NVIDIA ainda precisam de validação em aparelho para esta versão.

## Testes

```sh
bash foxy/build-plugins.sh
node foxy/tests/plugins.test.cjs
```

Testes executados no Node com host Phoenix simulado; WAVs sintéticos reais e análise espectral, confirmação, cancelamento, rejeição de formato inválido, privacidade e navegação. O APK local também passa por verificações de integridade, assinatura e compatibilidade com o Phoenix. Consulte `foxy/tests/RESULTADOS.txt`.

const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
function load(name, overrides={}){
 const calls={fetch:[],sheets:[],choices:[],copies:[],toast:[],css:[],hides:[],restored:[],pages:[],composer:[],opened:[],openedIn:[],removed:0,unload:[],actions:[],commands:{},clear:0};
 let schema, settings; const answers=[];
 const ui={choose:async o=>{calls.choices.push(o);return answers.shift()??0;},showSheet:async o=>{calls.sheets.push(o);return 0;},copy:t=>calls.copies.push(t),toast:t=>calls.toast.push(t),addMessageAction:o=>calls.actions.push(o),addComposerButton:o=>{calls.composer.push(o);return()=>calls.removed++;},foxyOpen:(action,channel)=>{calls.opened.push(action);calls.openedIn.push(channel);return true;},addHeaderButton:()=>{},openPage:o=>{calls.pages.push(o);return {close(){}}},disableHaptics:()=>{calls.hides.push("haptics");return()=>calls.restored.push("haptics");},hide:id=>{calls.hides.push(id);return()=>calls.restored.push(id);}};
 const phoenix={sleep:async()=>{},platform:'android',ui,settings:{define:s=>{schema=s;settings=Object.fromEntries(Object.entries(s).map(([k,v])=>[k,v.default??(v.type==='text'||v.type==='secret'?'':undefined)]));return settings;}},commands:{register:o=>calls.commands[o.name]=o.execute},themes:{supported:()=>true,setCss:s=>{calls.css.push(s);return true;},clear:()=>calls.clear++},onUnload:f=>calls.unload.push(f),fetch:async (url,req)=>{calls.fetch.push({url,req});return {ok:true,status:200,json:()=>({choices:[{message:{content:'Resposta simulada'}}]})};},...overrides};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../dist',name+'.js'),'utf8'),{phoenix});
 return {calls,settings,schema,answers,phoenix};
}
const ctx={currentUserId:'1',channelId:'2'};
function ai(){const p=load('foxy-ai');Object.assign(p.settings,{nvidiaKey:'fake-key',nvidiaModel:'nvidia/example'});return p;}
test('sem chave não envia',async()=>{const p=load('foxy-ai');await p.calls.commands.foxyai('teste',ctx);assert.equal(p.calls.fetch.length,0);});
test('cancelar impede envio',async()=>{const p=ai();p.answers.push(1);await p.calls.commands.foxyai('teste',ctx);assert.equal(p.calls.fetch.length,0);});
test('NVIDIA: requisição e resultado local',async()=>{const p=ai();await p.calls.commands.foxyai('teste',ctx);assert.equal(p.calls.fetch[0].url,'https://integrate.api.nvidia.com/v1/chat/completions');assert.equal(p.calls.fetch[0].req.body.messages.at(-1).content,'teste');assert.equal(p.calls.copies[0],'Resposta simulada');});
test('NVIDIA é o único provedor configurável',()=>{const p=ai();assert.ok(p.schema.nvidiaKey);assert.equal(p.schema.groqKey,undefined);assert.equal(p.schema.provider,undefined);});
test('mensagem longa não enviada',async()=>{const p=ai();await p.calls.commands.foxyai('x'.repeat(6001),ctx);assert.equal(p.calls.fetch.length,0);});
test('erro HTTP não revela resposta bruta',async()=>{const p=ai();p.phoenix.fetch=async()=>({ok:false,status:401,json:()=>{throw Error('não ler');}});await p.calls.commands.foxyai('oi',ctx);assert.match(p.calls.sheets[0].text,/401/);});
test('contexto isolado por conta e canal',async()=>{const p=ai();p.settings.remember=true;await p.calls.commands.foxyai('a',ctx);await p.calls.commands.foxyai('b',ctx);assert.equal(p.calls.fetch[1].req.body.messages.length,4);await p.calls.commands.foxyai('c',{currentUserId:'3',channelId:'2'});assert.equal(p.calls.fetch[2].req.body.messages.length,2);});
test('limpar contexto não reenvia histórico',async()=>{const p=ai();p.settings.remember=true;await p.calls.commands.foxyai('a',ctx);p.schema.clear.onPress();await p.calls.commands.foxyai('b',ctx);assert.equal(p.calls.fetch[1].req.body.messages.length,2);});
test('descarregar durante confirmação não envia',async()=>{const p=ai();const q=p.calls.commands.foxyai('a',ctx);p.calls.unload[0]();await q;assert.equal(p.calls.fetch.length,0);});
test('tema original por padrão e AMOLED opcional',()=>{const p=load('foxy-themes');assert.equal(p.calls.clear,0);p.settings.preset='amoled';p.schema.preset.onChange();assert.match(p.calls.css.at(-1),/--bg-primary: #000000/);});
test('tema customizado inválido é rejeitado',()=>{const p=load('foxy-themes');p.settings.preset='custom';p.settings.background='red;bad';p.schema.apply.onPress();assert.equal(p.calls.css.length,0);});
test('tema pode ser restaurado',()=>{const p=load('foxy-themes');p.settings.preset='amoled';p.schema.preset.onChange();p.schema.reset.onPress();p.schema.reset.onPress();assert.equal(p.calls.clear,1);});
test('links: sinaliza domínio enganoso e HTTP',async()=>{const p=load('foxy-tools');await p.calls.commands.foxylink('http://discord-nitro.example/');assert.match(p.calls.sheets[0].text,/sem HTTPS/);assert.match(p.calls.sheets[0].text,/domínio não reconhecido/);assert.equal(p.calls.fetch.length,0);});
test('links: domínio Discord conhecido sem garantia',async()=>{const p=load('foxy-tools');await p.calls.commands.foxylink('https://discord.com/');assert.match(p.calls.sheets[0].text,/nem garante segurança/);assert.doesNotMatch(p.calls.sheets[0].text,/domínio não reconhecido/);});
test('painel e reversão da interface compacta',()=>{const p=load('foxy-center');p.calls.commands.foxy();assert.equal(p.calls.pages[0].title,'FoxyCord');p.settings.profile="eco";p.schema.profile.onChange();assert.equal(p.calls.hides.length,2);p.calls.unload[0]();assert.equal(p.calls.restored.length,2);});

const settle=()=>new Promise(r=>setImmediate(r));
const attachment={filename:'voice.wav',size:44,url:'https://cdn.discordapp.com/attachments/1/2/voice.wav',content_type:'audio/wav'};
function wav(){const b=Buffer.alloc(48);b.write('RIFF');b.writeUInt32LE(40,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(4,40);b.writeInt16LE(16384,44);return b;}
test('transcrição envia bytes apenas após confirmação, sem chave ao CDN',async()=>{const p=ai();let log=[];p.phoenix.fetch=async(url,req)=>{log.push({url,req});return log.length===1?{ok:true,bytes:()=>wav()}:{ok:true,status:200,json:()=>({choices:[{message:{content:'transcrito'}}]})};};const act=p.calls.actions.find(x=>x.label==='Transcrever áudio');assert.equal(act.visible({message:{attachments:[attachment]}}),true);act.onPress({message:{attachments:[attachment]}});await settle();assert.equal(log.length,2);assert.equal(log[0].req,undefined);assert.match(log[1].url,/integrate.api.nvidia.com/);assert.equal(log[1].req.body.model,'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning');assert.match(log[1].req.body.messages[0].content[0].audio_url.url,/data:audio\/wav;base64,/);assert.equal(p.calls.copies[0],'transcrito');});
test('transcrição cancelada não baixa anexo',async()=>{const p=ai();p.answers.push(1);p.calls.actions.find(x=>x.label==='Transcrever áudio').onPress({message:{attachments:[attachment]}});await settle();assert.equal(p.calls.fetch.length,0);});
test('transcrição rejeita outro domínio e OGG',()=>{const p=ai();const a=p.calls.actions.find(x=>x.label==='Transcrever áudio');for(const x of [{...attachment,url:'https://example.org/voice.wav'},{...attachment,filename:'voice.ogg'},{...attachment,size:130001},{...attachment,ephemeral:true}])assert.equal(a.visible({message:{attachments:[x]}}),false);});
test('áudio WAV: medição de pico',async()=>{const p=load('foxy-audio',{fetch:async()=>({ok:true,bytes:()=>wav()})});p.calls.actions[0].onPress({message:{attachments:[attachment]}});await settle();assert.match(p.calls.copies[0],/Pico: -6.0 dBFS/);});
test('mídia: metadados sem download',async()=>{const p=load('foxy-media');p.calls.actions[0].onPress({message:{attachments:[attachment]}});await settle();assert.match(p.calls.copies[0],/voice.wav/);assert.equal(p.calls.fetch.length,0);});
test('central: navegação real para perfis',()=>{const p=load('foxy-center');p.calls.commands.foxy();const home=p.calls.pages[0];home.sections.flatMap(s=>s.buttons||[]).find(b=>b.label==='Desempenho').onPress();assert.equal(p.calls.pages.at(-1).title,'Desempenho');p.calls.pages.at(-1).sections.flatMap(s=>s.buttons||[]).find(b=>b.label==='Economia').onPress();assert.equal(p.settings.profile,'eco');});
function sineWav(hz=16000,seconds=1,freq=440,ch=1){const n=hz*seconds,b=Buffer.alloc(44+n*ch*2);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(ch,22);b.writeUInt32LE(hz,24);b.writeUInt32LE(hz*ch*2,28);b.writeUInt16LE(ch*2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*ch*2,40);for(let i=0;i<n;i++)for(let c=0;c<ch;c++)b.writeInt16LE(Math.round(8000*Math.sin(2*Math.PI*freq*i/hz)),44+(i*ch+c)*2);return b;}
function voice(){const p=load('foxy-audio');p.shared=[];p.phoenix.ui.foxyShareWav=async data=>{p.shared.push(Buffer.from(data));return true;};return p;}
const action=p=>p.calls.actions.find(x=>x.label==='Modificar voz');
test('cancelar conversão não baixa o anexo',async()=>{const p=voice();p.answers.push(0,1);action(p).onPress({message:{attachments:[attachment]}});await settle();assert.equal(p.calls.fetch.length,0);assert.equal(p.shared.length,0);});
test('sem runtime Android próprio não tenta baixar nem enviar',async()=>{const p=load('foxy-audio');action(p).onPress({message:{attachments:[attachment]}});await settle();assert.equal(p.calls.fetch.length,0);assert.match(p.calls.toast.at(-1),/APK FoxyCord/);});
test('sete perfis geram WAV real sem chamadas HTTP externas',async()=>{for(let mode=0;mode<7;mode++){const p=voice();const input=sineWav();p.settings.pitch=3;p.phoenix.fetch=async(url,req)=>{p.calls.fetch.push({url,req});return {ok:true,bytes:()=>input};};p.answers.push(mode,0,0);action(p).onPress({message:{attachments:[{...attachment,size:input.length}]}});await settle();assert.equal(p.calls.fetch.length,1);assert.equal(p.calls.fetch[0].req,undefined);assert.equal(p.shared.length,1);const out=p.shared[0];assert.equal(out.toString('ascii',0,4),'RIFF');assert.equal(out.length,input.length);assert.equal(out.readUInt32LE(40),input.length-44);assert.notDeepEqual(out,input);assert.ok(out.subarray(100,10000).some(x=>x!==0));}});
test('seletor de arquivos local funciona sem conexão',async()=>{const p=voice();p.phoenix.ui.foxyPickWav=async()=>sineWav(16000,1,440,2);p.answers.push(2,0,0);await p.calls.commands.foxyvoice();assert.equal(p.calls.fetch.length,0);assert.equal(p.shared[0].readUInt16LE(22),2);});
test('descartar não exporta',async()=>{const p=voice();p.phoenix.ui.foxyPickWav=async()=>sineWav();p.answers.push(0,0,1);await p.calls.commands.foxyvoice();assert.equal(p.shared.length,0);});
test('WAV inválido ou superior a 30 segundos não exporta',async()=>{for(const d of [Buffer.alloc(44),sineWav(8000,31)]){const p=voice();p.phoenix.ui.foxyPickWav=async()=>d;p.answers.push(0,0);await p.calls.commands.foxyvoice();assert.equal(p.shared.length,0);}});
test('WAV com cabeçalho truncado não exporta',async()=>{const p=voice();p.phoenix.ui.foxyPickWav=async()=>sineWav().subarray(0,200);p.answers.push(0,0);await p.calls.commands.foxyvoice();assert.equal(p.shared.length,0);});
test('Voice Studio rejeita anexo externo, efêmero ou comprimido',()=>{const p=voice();for(const x of [{...attachment,size:12*1024*1024+1},{...attachment,url:'https://example.com/voice.wav'},{...attachment,ephemeral:true},{...attachment,filename:'voice.ogg'}])assert.equal(action(p).visible({message:{attachments:[x]}}),false);});
test('aumento e redução de pitch são mensuráveis',async()=>{const powers=[];for(const mode of [0,1]){const p=voice();p.phoenix.ui.foxyPickWav=async()=>sineWav();p.answers.push(mode,0,0);await p.calls.commands.foxyvoice();const d=p.shared[0];let best=[0,0];for(let f=240;f<690;f+=5){let a=0,b=0;for(let i=2000;i<14000;i+=2){const x=d.readInt16LE(44+i*2);a+=x*Math.cos(2*Math.PI*f*i/16000);b+=x*Math.sin(2*Math.PI*f*i/16000);}if(a*a+b*b>best[1])best=[f,a*a+b*b];}powers.push(best[0]);}assert.ok(powers[0]<400,JSON.stringify(powers));assert.ok(powers[1]>490,JSON.stringify(powers));});

test('atalho escolhe e restaura as cores do Discord', async () => {
  const p = load('foxy-themes');
  p.answers.push(1, 0);
  await p.calls.commands.foxytema();
  assert.match(p.calls.css.at(-1), /--channeltextarea-background: #20242B/);
  await p.calls.commands.foxytema();
  assert.equal(p.calls.clear, 1);
});

test('reaplicar o mesmo perfil preserva os controles ativos', () => {
  const p = load('foxy-center');
  p.settings.profile = 'eco';
  p.schema.profile.onChange();
  p.schema.profile.onChange();
  assert.deepEqual(p.calls.hides, ['composer.gift', 'haptics']);
  assert.deepEqual(p.calls.restored, []);
  p.settings.profile = 'compact';
  p.schema.profile.onChange();
  assert.deepEqual(p.calls.restored, ['haptics']);
});

test('WAV em uma vista com deslocamento ímpar usa a leitura compatível', async () => {
  const p = voice();
  const input = sineWav();
  const padded = Buffer.concat([Buffer.alloc(1), input]);
  p.phoenix.ui.foxyPickWav = async () => padded.subarray(1);
  p.answers.push(2, 0, 0);
  await p.calls.commands.foxyvoice();
  assert.equal(p.shared[0].length, input.length);
  assert.notDeepEqual(p.shared[0], input);
});

test('botão Foxy abre ações diretas e pode ser ocultado', async () => {
  const p = load('foxy-center');
  assert.equal(p.calls.composer[0].label, 'Atalhos Foxy');
  for (const [index, action] of ['assistant', 'audio', 'themes', 'api', 'auto', 'reactions'].entries()) {
    p.answers.push(index);
    p.calls.composer[0].onPress(ctx);
    await settle();
    assert.equal(p.calls.opened.at(-1), action);
    assert.equal(p.calls.openedIn.at(-1), '2');
  }
  p.answers.push(6);
  p.calls.composer[0].onPress();
  await settle();
  assert.equal(p.calls.pages.at(-1).title, 'FoxyCord');
  p.settings.shortcuts = false;
  p.schema.shortcuts.onChange();
  assert.equal(p.calls.removed, 1);
});

test('estrela abre a central se a folha de atalhos não estiver disponível', async () => {
  const p = load('foxy-center');
  p.phoenix.ui.choose = async () => { throw Error('folha indisponível'); };
  p.calls.composer[0].onPress(ctx);
  await settle();
  const page = p.calls.pages.at(-1);
  assert.equal(page.title, 'FoxyCord');
  const buttons = page.sections.flatMap(section => section.buttons ?? []);
  buttons.find(button => button.label === 'Configurar NVIDIA').onPress();
  buttons.find(button => button.label === 'Respostas automáticas').onPress();
  assert.deepEqual(p.calls.opened, ['api', 'auto']);
  assert.deepEqual(p.calls.openedIn, ['2', '2']);
});

test('assistente sem chave abre a configuração NVIDIA sem precisar de uma folha', async () => {
  const p = load('foxy-ai');
  p.phoenix.ui.showSheet = async () => { throw Error('folha indisponível'); };
  await p.schema.assistantPage.onPress();
  assert.equal(p.calls.pages.at(-1).title, 'Configurar NVIDIA');
  assert.equal(p.calls.fetch.length, 0);
});

test('modelo NVIDIA pode ser escolhido quando a folha falha', async () => {
  const p = ai();
  p.phoenix.ui.choose = async () => { throw Error('folha indisponível'); };
  p.schema.setup.onPress();
  let page = p.calls.pages.at(-1);
  page.sections.flatMap(section => section.buttons ?? [])
    .find(button => button.label === 'Escolher modelo').onPress();
  await settle();
  page = p.calls.pages.at(-1);
  assert.equal(page.title, 'Modelo NVIDIA para conversas');
  page.sections[0].buttons[1].onPress();
  assert.equal(p.settings.nvidiaModel, 'nvidia/nemotron-3.5-lightning-30b-a3b');
  assert.equal(p.calls.pages.at(-1).title, 'Configurar NVIDIA');
});

test('assistente volta a exibir ajuda e configuração se a folha falhar fora do chat', async () => {
  const p = ai();
  p.phoenix.ui.showSheet = async () => { throw Error('folha indisponível'); };
  await p.calls.commands.foxyperguntar();
  const page = p.calls.pages.at(-1);
  assert.equal(page.title, 'IA no chat');
  page.sections.find(section => section.type === 'buttons').buttons[0].onPress();
  assert.equal(p.calls.pages.at(-1).title, 'Configurar NVIDIA');
  assert.equal(p.calls.fetch.length, 0);
});

test('configuração mascarada usa modelo recomendado e pede consentimento para testar', async () => {
  const p = load('foxy-ai');
  p.calls.commands.foxyconfig();
  const key = p.calls.pages.at(-1).sections.find(section => section.secret);
  assert.equal(key.type, 'input');
  key.onSubmit('chave-inválida');
  assert.equal(p.settings.nvidiaKey, '');
  const fixture = 'nvapi-fixture123';
  key.onSubmit(fixture);
  const config = p.calls.pages.at(-1);
  assert.equal(p.settings.nvidiaKey, fixture);
  assert.ok(!JSON.stringify(config).includes(fixture));
  const testConnection = config.sections.flatMap(section => section.buttons ?? [])
    .find(button => button.label === 'Testar conexão');
  p.answers.push(1);
  testConnection.onPress();
  await settle();
  assert.equal(p.calls.fetch.length, 0);
  p.answers.push(0);
  testConnection.onPress();
  await settle();
  const req = p.calls.fetch[0].req;
  assert.equal(req.body.model, 'nvidia/nemotron-3.5-bolt-e4b');
  assert.equal(req.body.messages[0].content, 'Olá');
  assert.match(p.calls.sheets.at(-1).text, /responderam corretamente/);
});

test('IA usa o rascunho do chat após confirmação e oferece a resposta no mesmo chat', async () => {
  const p = ai();
  const inserted = [];
  p.phoenix.ui.foxyDraft = () => ({ ...ctx, text: 'Minha pergunta', useText: text => inserted.push(text) });
  p.answers.push(0, 1);
  await p.calls.commands.foxyperguntar();
  assert.equal(p.calls.fetch.length, 0);
  p.answers.push(0, 0);
  await p.calls.commands.foxyperguntar();
  assert.equal(p.calls.fetch[0].req.body.messages.at(-1).content, 'Minha pergunta');
  assert.equal(p.calls.pages.length, 0);
  assert.equal(p.calls.sheets[0].options[0], 'Substituir meu rascunho');
  assert.deepEqual(inserted, ['Resposta simulada']);
});

test('Aurora inclui cores para os modos claro e escuro', () => {
  const p = load('foxy-themes');
  p.settings.preset = 'aurora';
  p.schema.preset.onChange();
  assert.match(p.calls.css.at(-1), /--accent-color: #62E8E0/);
  assert.match(p.calls.css.at(-1), /\.theme-light \{ --bg-primary: #F1F6FF/);
});

test('configuração antiga migra o modelo retirado para Nemotron sem trocar a chave', async () => {
  const p = ai();
  p.settings.nvidiaModel = 'meta/llama-3.1-8b-instruct';
  await p.calls.commands.foxyai('Olá', ctx);
  assert.equal(p.calls.fetch[0].req.body.model, 'nvidia/nemotron-3.5-bolt-e4b');
  assert.equal(p.settings.nvidiaKey, 'fake-key');
});

test('HTTP 410 permite trocar de modelo sem reenviar a pergunta', async () => {
  const p = ai();
  p.phoenix.fetch = async (url, req) => {
    p.calls.fetch.push({ url, req });
    return { ok: false, status: 410 };
  };
  p.answers.push(0, 1);
  await p.calls.commands.foxyai('Olá', ctx);
  assert.match(p.calls.sheets[0].text, /HTTP 410/);
  assert.equal(p.calls.sheets[0].options[0], 'Escolher modelo');
  assert.equal(p.settings.nvidiaModel, 'nvidia/nemotron-3.5-lightning-30b-a3b');
  assert.equal(p.calls.fetch.length, 1);
});

function autoAi(values = new Map()) {
  let deliver;
  const posts = [];
  let account = '1';
  const p = load('foxy-ai', {
    storage: { get: key => values.get(key), set: (key, value) => values.set(key, value) },
    gateway: { messageCreate: Symbol('MESSAGE_CREATE') },
    on: (_signal, handler) => { deliver = handler; },
    discord: {
      me: async () => ({ id: account }),
      post: async (route, body) => { posts.push({ route, body }); return { ok: true }; },
    },
  });
  p.settings.nvidiaKey = 'fake-key';
  const incoming = { id: '100', channel_id: '2', author: { id: '3' },
    type: 0, flags: 0, timestamp: new Date().toISOString(), content: 'Oi, FOXY!' };
  return { ...p, posts, emit: (overrides = {}) => deliver?.({ ...incoming, ...overrides }),
    account: id => { account = id; } };
}

test('resposta automática exige confirmação para ativar no canal e usa resposta sem menção', async () => {
  const p = autoAi();
  p.emit();
  await settle();
  p.answers.push(1);
  await p.calls.commands.foxyauto('ligar', ctx);
  p.emit();
  await settle();
  assert.equal(p.calls.fetch.length, 0);
  p.answers.push(0);
  await p.calls.commands.foxyauto('ligar', ctx);
  p.emit();
  await settle();
  assert.equal(p.calls.fetch.length, 1);
  assert.equal(p.calls.fetch[0].req.body.messages[1].content, 'Oi, FOXY!');
  assert.equal(p.posts[0].route, '/channels/2/messages');
  assert.equal(p.posts[0].body.message_reference.message_id, '100');
  assert.equal(p.posts[0].body.allowed_mentions.parse.length, 0);
  assert.equal(p.posts[0].body.allowed_mentions.replied_user, false);
  assert.equal(p.posts[0].body.content, "Resposta simulada");
  p.emit();
  p.emit({ id: '101' });
  await settle();
  assert.equal(p.posts.length, 1);
});

test('resposta automática ignora bots, conta própria, URLs, mensagens antigas e outros canais', async () => {
  const p = autoAi();
  await p.calls.commands.foxyauto('ligar', ctx);
  for (const input of [
    { channel_id: '99' }, { author: { id: '1' } }, { author: { id: '3', bot: true } },
    { webhook_id: '4' }, { content: 'FoxyCord é legal' },
    { content: 'Veja https://example.org/Foxy' },
    { timestamp: '2000-01-01T00:00:00.000Z' },
  ]) {
    p.emit(input);
    await settle();
  }
  p.account('80');
  p.emit();
  await settle();
  assert.equal(p.calls.fetch.length, 0);
  assert.equal(p.posts.length, 0);
});

test('desligar enquanto NVIDIA responde impede a publicação', async () => {
  const p = autoAi();
  await p.calls.commands.foxyauto('ligar', ctx);
  let complete;
  p.phoenix.fetch = () => new Promise(resolve => { complete = resolve; });
  p.emit();
  await settle();
  await p.calls.commands.foxyauto('desligar', ctx);
  complete({ ok: true, json: () => ({ choices: [{ message: { content: 'Teste' } }] }) });
  await settle();
  assert.equal(p.posts.length, 0);
});

test('modo global exige confirmação, responde em DM e persiste ao reabrir', async () => {
  const preferences = new Map();
  const p = autoAi(preferences);
  p.answers.push(1);
  await p.calls.commands.foxyauto('global ligar', ctx);
  p.emit({ channel_id: '29', channel_type: 1 });
  await settle();
  assert.equal(p.calls.fetch.length, 0);

  p.answers.push(0);
  await p.calls.commands.foxyauto('global ligar', ctx);
  assert.match(p.calls.toast.at(-1), /global ligada/);
  const reopened = autoAi(preferences);
  reopened.emit({ channel_id: '29', channel_type: 1 });
  await settle();
  assert.equal(reopened.posts[0].route, '/channels/29/messages');
});

test('modo global é restrito à conta que o autorizou', async () => {
  const p = autoAi();
  await p.calls.commands.foxyauto('global ligar', ctx);
  p.account('80');
  p.emit({ channel_id: '29' });
  await settle();
  assert.equal(p.calls.fetch.length, 0);
  assert.equal(p.posts.length, 0);
});

test('desligar global preserva ativações por canal da versão anterior', async () => {
  const preferences = new Map([['autoReplyChannels', [{ account: '1', channel: '2' }]]]);
  const p = autoAi(preferences);
  await p.calls.commands.foxyauto('global ligar', ctx);
  await p.calls.commands.foxyauto('global desligar', ctx);
  p.emit({ channel_id: '29' });
  await settle();
  assert.equal(p.posts.length, 0);
  p.emit();
  await settle();
  assert.equal(p.posts[0].route, '/channels/2/messages');
});

test('desligar o global enquanto NVIDIA responde descarta o resultado pendente', async () => {
  const p = autoAi();
  await p.calls.commands.foxyauto('global ligar', ctx);
  let complete;
  p.phoenix.fetch = () => new Promise(resolve => { complete = resolve; });
  p.emit({ channel_id: '29' });
  await settle();
  await p.calls.commands.foxyauto('global desligar', ctx);
  complete({ ok: true, json: () => ({ choices: [{ message: { content: 'Teste' } }] }) });
  await settle();
  assert.equal(p.posts.length, 0);
});

function reactFoxy() {
  const puts = [];
  const waits = [];
  const p = load('foxy-tools', {
    sleep: async ms => { waits.push(ms); },
    discord: {
      me: async () => ({ id: '1' }),
      put: async route => { puts.push(route); return { ok: true, status: 204 }; },
    },
  });
  const onMessage = p.calls.actions.find(action => action.label === 'Reações Foxy');
  const run = (reactions = []) => onMessage.onPress({
    ...ctx, messageId: '38', message: { type: 0, reactions },
  });
  return { ...p, puts, waits, run };
}

test('Reações Foxy exige confirmação e pula reações próprias', async () => {
  const p = reactFoxy();
  p.answers.push(4, 1);
  p.run();
  await settle();
  assert.equal(p.puts.length, 0);
  p.answers.push(4, 0);
  p.run([{ emoji: { id: null, name: '🦊' }, me: true }]);
  await settle();
  assert.equal(p.puts.length, 3);
  assert.ok(p.puts.every(route => route.startsWith('/channels/2/messages/38/reactions/')));
  assert.ok(!p.puts.some(route => route.includes(encodeURIComponent('🦊'))));
  assert.deepEqual(p.waits, [1200, 1200]);
});

test('conjunto pessoal aceita emoji customizado e preserva sequências Unicode', async () => {
  const p = reactFoxy();
  p.calls.commands.foxyreact('');
  const input = p.calls.pages.at(-1).sections.find(section => section.type === 'input');
  input.onSubmit('texto comum');
  assert.equal(p.settings.packOne, '');
  input.onSubmit('👩🏾‍💻 🇧🇷, ❤️ ❤ <:fox:777> <a:alias:777>');
  assert.equal(p.settings.packOne, '👩🏾‍💻 🇧🇷 ❤️ <:fox:777>');
  p.answers.push(8, 0);
  p.run();
  await settle();
  assert.deepEqual(p.puts.map(route => decodeURIComponent(route.split('/').at(-2))),
    ['👩🏾‍💻', '🇧🇷', '❤️', 'fox:777']);
});

test('20 tipos existentes impedem novos tipos e preservam o reuso dos atuais', async () => {
  const p = reactFoxy();
  const existing = Array.from({ length: 19 }, (_, i) => ({
    emoji: { id: String(100 + i), name: 'servidor' }, me: false,
  }));
  existing.push({ emoji: { id: null, name: '🦊' }, me: false });
  p.answers.push(4, 0);
  p.run(existing);
  await settle();
  assert.equal(p.puts.length, 1);
  assert.ok(p.puts[0].includes(encodeURIComponent('🦊')));
});

test('aplicação para no limite da API sem tentar enviar novamente', async () => {
  const p = reactFoxy();
  p.phoenix.discord.put = async route => {
    p.puts.push(route);
    return { ok: false, status: 429 };
  };
  p.run();
  await settle();
  assert.equal(p.puts.length, 1);
  assert.match(p.calls.toast.at(-1), /limitou as reações/);
});

test('comando parar interrompe o lote entre reações', async () => {
  const p = reactFoxy();
  let resume;
  p.phoenix.sleep = () => new Promise(resolve => { resume = resolve; });
  p.run();
  await settle();
  assert.equal(p.puts.length, 1);
  p.calls.commands.foxyreact('parar');
  resume();
  await settle();
  assert.equal(p.puts.length, 1);
  assert.match(p.calls.toast.at(-1), /cancelada/);
});

test('teste usa modelos da NVIDIA e salva o que retornar texto após um 404', async () => {
  const p = ai();
  p.settings.nvidiaModel = 'google/gemma-3-4b-it';
  p.phoenix.fetch = async (url, req) => {
    p.calls.fetch.push({ url, req });
    if (p.calls.fetch.length === 1) return { ok: false, status: 404 };
    return { ok: true, json: () => ({ choices: [{ message: { content: 'Olá!' } }] }) };
  };
  p.calls.commands.foxyconfig();
  assert.equal(p.calls.pages[0].sections.find(section => section.title === 'Modelo ativo').text,
    'nvidia/nemotron-3.5-bolt-e4b');
  p.calls.pages[0].sections.flatMap(section => section.buttons ?? [])
    .find(button => button.label === 'Testar conexão').onPress();
  await settle();
  assert.equal(p.calls.fetch.length, 2);
  assert.equal(p.calls.fetch[1].req.body.model, 'nvidia/nemotron-3.5-lightning-30b-a3b');
  assert.equal(p.settings.nvidiaModel, p.calls.fetch[1].req.body.model);
  assert.ok(p.calls.fetch.every(call => call.req.body.messages[0].content === 'Olá'));
  assert.match(p.calls.sheets.at(-1).text, /responderam corretamente/);
});

test('teste para com chave recusada ou cota excedida', async () => {
  for (const status of [401, 403, 429]) {
    const p = ai();
    p.phoenix.fetch = async (url, req) => {
      p.calls.fetch.push({ url, req });
      return { ok: false, status };
    };
    p.calls.commands.foxyconfig();
    p.calls.pages[0].sections.flatMap(section => section.buttons ?? [])
      .find(button => button.label === 'Testar conexão').onPress();
    await settle();
    assert.equal(p.calls.fetch.length, 1);
    assert.equal(p.settings.nvidiaModel, 'nvidia/example');
  }
});

test('configuração e /foxyai vazio orientam no chat sem criar página nem enviar dados', async () => {
  const p = ai();
  p.schema.assistantPage.onPress();
  await settle();
  await p.calls.commands.foxyai('', ctx);
  assert.equal(p.calls.pages.length, 0);
  assert.equal(p.calls.sheets.length, 2);
  assert.equal(p.calls.sheets.at(-1).title, 'IA no chat');
  assert.equal(p.calls.fetch.length, 0);
});

test('configurações ligam e desligam o modo global sem comandos', async () => {
  const p = autoAi();
  const button = label => p.calls.pages.at(-1).sections.flatMap(section => section.buttons ?? [])
    .find(entry => entry.label === label);
  p.schema.autoPage.onPress();
  await settle();
  assert.equal(p.calls.pages.at(-1).title, 'Respostas automáticas');
  assert.equal(button('Ligar neste chat'), undefined);
  button('Ligar modo global').onPress();
  await settle();
  assert.match(p.calls.pages.at(-1).sections[0].text, /global ativo/);
  button('Desligar modo global').onPress();
  await settle();
  assert.match(p.calls.pages.at(-1).sections[0].text, /global desligado/);
});

test('atalho no chat liga as respostas só neste chat sem digitar barra', async () => {
  const p = autoAi();
  await p.calls.commands.foxyajustesauto('2');
  const buttons = p.calls.pages.at(-1).sections.flatMap(section => section.buttons ?? []);
  buttons.find(button => button.label === 'Ligar neste chat').onPress();
  await settle();
  p.emit({ channel_id: '29' });
  await settle();
  assert.equal(p.posts.length, 0);
  p.emit();
  await settle();
  assert.equal(p.posts[0].route, '/channels/2/messages');
});

test('botão de paleta nas configurações funciona sem comandos', async () => {
  const p = load('foxy-themes');
  p.answers.push(1);
  p.schema.palette.onPress();
  await settle();
  assert.match(p.calls.css.at(-1), /--bg-primary: #14161B/);
});

test('contexto autorizado usa apenas mensagens anteriores da mesma conversa', async () => {
  const p = autoAi();
  const reads = [];
  const message = (id, channel_id, content, fields = {}) => ({
    id, channel_id, content, author: { id: '3' }, type: 0, flags: 0, ...fields,
  });
  p.phoenix.discord.get = async route => {
    reads.push(route);
    return { ok: true, json: () => [
      message('99', '2', 'O jogo é amanhã', { author: { id: '3', global_name: 'Lia' } }),
      message('98', '44', 'Mensagem de outro canal'),
      message('97', '2', 'nvapi-EXEMPLO123 https://example.net/ <@123>'),
      message('96', '2', 'Saída de bot', { author: { id: '8', bot: true } }),
      message('100', '2', 'Mensagem que disparou a resposta'),
    ] };
  };
  await p.calls.commands.foxyauto('ligar', ctx);
  p.schema.autoPage.onPress();
  await settle();
  p.calls.pages.at(-1).sections.flatMap(section => section.buttons ?? [])
    .find(button => button.label === 'Usar contexto recente').onPress();
  await settle();
  p.emit();
  await settle();
  assert.deepEqual(reads, ['/channels/2/messages?before=100&limit=10']);
  const prompt = JSON.parse(p.calls.fetch[0].req.body.messages.at(-1).content);
  assert.deepEqual(prompt, { trechos_anteriores: [
    { autor: 'Pessoa', texto: '[credencial] [link] [menção]' },
    { autor: 'Lia', texto: 'O jogo é amanhã' },
  ], autor_atual: 'Pessoa', mensagem_atual: 'Oi, FOXY!' });
  assert.equal(p.posts[0].body.content, 'Resposta simulada');
});

test('falha ao buscar contexto preserva a resposta com a mensagem atual', async () => {
  const values = new Map([['autoReplyPreferences', {
    channels: [], globalAccounts: ['1'], contextAccounts: ['1'],
  }]]);
  const p = autoAi(values);
  p.phoenix.discord.get = async () => ({ ok: false, status: 403 });
  p.emit();
  await settle();
  assert.equal(p.calls.fetch[0].req.body.messages.at(-1).content, 'Oi, FOXY!');
  assert.equal(p.posts.length, 1);
});

test('aviso de bump exige confirmação e só acompanha o bot e canal escolhidos', async () => {
  const notices = [];
  const values = new Map();
  let deliver;
  const p = load('foxy-tools', {
    storage: { get: key => values.get(key), set: (key, value) => values.set(key, value) },
    gateway: { messageCreate: Symbol('MESSAGE_CREATE') },
    on: (_signal, handler) => { deliver = handler; },
    discord: { me: async () => ({ id: '1' }) },
  });
  p.phoenix.ui.notify = notice => { notices.push(notice); return () => {}; };
  const alert = { id: '100', guild_id: '77', channel_id: '2', flags: 0, author: { id: '3', bot: true },
    timestamp: new Date().toISOString(), content: 'Ei, já está na hora de dar </bump:88> novamente!' };
  const row = p.calls.actions.find(action => action.label === 'Lembrete de bump');
  assert.ok(row.visible({ message: alert }));
  assert.equal(row.visible({ message: { ...alert, author: { id: '3' } } }), false);

  deliver(alert);
  await settle();
  assert.equal(notices.length, 0);
  p.answers.push(1);
  row.onPress({ ...ctx, message: alert });
  await settle();
  deliver(alert);
  await settle();
  assert.equal(notices.length, 0);

  row.onPress({ ...ctx, message: alert });
  await settle();
  deliver({ ...alert, channel_id: '44' });
  deliver({ ...alert, author: { id: '77', bot: true } });
  deliver(alert);
  deliver(alert);
  await settle();
  assert.equal(notices.length, 1);
  assert.equal(p.calls.copies.length, 0);
  notices[0].onPress();
  assert.deepEqual(p.calls.copies, ['/bump']);
});

test('atalho na central abre Configurar NVIDIA sem passar canal indefinido', () => {
  const p = load('foxy-center');
  const opened = [];
  p.phoenix.ui.foxyOpen = (...args) => {
    if (args.length !== 1) throw Error('argumento separado não esperado');
    opened.push(args[0]);
    return true;
  };
  p.calls.commands.foxy();
  p.calls.pages[0].sections.flatMap(section => section.buttons ?? [])
    .find(button => button.label === 'Configurar NVIDIA').onPress();
  assert.deepEqual(opened, ['api']);
  assert.equal(p.calls.toast.length, 0);
});

test('IA funciona em mensagem própria e preserva a opção de usar no rascunho', async () => {
  const p = ai();
  const inserted = [];
  p.phoenix.ui.foxyDraft = () => ({ ...ctx, text: '', useText: text => inserted.push(text) });
  p.answers.push(2, 0);
  const action = p.calls.actions.find(entry => entry.label === 'Assistente Foxy');
  action.onPress({ ...ctx, messageId: '99', message: { author: { id: '1' }, content: 'Hello' } });
  await settle();
  assert.match(p.calls.fetch[0].req.body.messages[0].content, /Traduzir para português/);
  assert.equal(p.calls.fetch[0].req.body.messages.at(-1).content, 'Hello');
  assert.deepEqual(inserted, ['Resposta simulada']);
});

test('resultado de outro chat pode ser copiado sem tocar no rascunho atual', async () => {
  const p = ai();
  p.phoenix.ui.foxyDraft = () => ({ ...ctx, channelId: '123', text: 'Outro chat',
    useText: () => { throw Error('não deve substituir'); } });
  const action = p.calls.actions.find(entry => entry.label === 'Assistente Foxy');
  action.onPress({ ...ctx, messageId: '99', message: { content: 'Olá' } });
  await settle();
  assert.deepEqual(p.calls.copies, ['Resposta simulada']);
  assert.equal(p.calls.sheets[0].options[0], 'Copiar');
});

test('fila atende pessoas diferentes na ordem das mensagens e mantém cada resposta na sua conversa', async () => {
  const values = new Map([['autoReplyPreferences', {
    channels: [], globalAccounts: ['1'], contextAccounts: [],
  }]]);
  const p = autoAi(values);
  let finishFirst;
  p.phoenix.fetch = async (url, req) => {
    p.calls.fetch.push({ url, req });
    if (p.calls.fetch.length === 1) await new Promise(resolve => { finishFirst = resolve; });
    const answer = req.body.messages.at(-1).content;
    return { ok: true, status: 200, json: () => ({ choices: [{ message: { content: answer } }] }) };
  };
  p.emit({ id: '101', author: { id: '3' }, content: 'Foxy primeira' });
  await settle();
  p.emit({ id: '102', author: { id: '4' }, channel_id: '29', content: 'Foxy segunda' });
  p.emit({ id: '103', author: { id: '5' }, content: 'Foxy terceira' });
  p.emit({ id: '104', author: { id: '3' }, content: 'Foxy repetida' });
  assert.equal(p.calls.fetch.length, 1);
  finishFirst();
  await settle();
  assert.deepEqual(p.posts.map(post => [post.route, post.body.message_reference.message_id, post.body.content]), [
    ['/channels/2/messages', '101', 'Foxy primeira'],
    ['/channels/29/messages', '102', 'Foxy segunda'],
    ['/channels/2/messages', '103', 'Foxy terceira'],
  ]);
});

test('menção atinge o autor e reação configurada é aplicada à mensagem original', async () => {
  const p = autoAi();
  const reactions = [];
  p.phoenix.discord.put = async route => { reactions.push(route); return { ok: true, status: 204 }; };
  await p.calls.commands.foxyauto('ligar', ctx);
  p.schema.autoPage.onPress();
  await settle();
  const button = prefix => p.calls.pages.at(-1).sections.flatMap(section => section.buttons ?? [])
    .find(entry => entry.label.startsWith(prefix));
  p.answers.push(0);
  button('Mencionar autor').onPress();
  await settle();
  p.answers.push(2);
  button('Reagir à mensagem').onPress();
  await settle();
  p.emit({ id: '101', author: { id: '3' } });
  await settle();
  assert.equal(p.posts[0].body.allowed_mentions.replied_user, true);
  assert.equal(p.posts[0].body.allowed_mentions.parse.length, 0);
  assert.deepEqual(reactions, [`/channels/2/messages/101/reactions/${encodeURIComponent('✨')}/@me`]);
});

test('desligar descarta toda a fila e nenhum pedido pendente é enviado', async () => {
  const p = autoAi();
  await p.calls.commands.foxyauto('ligar', ctx);
  let complete;
  let sent = 0;
  p.phoenix.fetch = () => {
    sent++;
    return new Promise(resolve => { complete = resolve; });
  };
  p.emit({ id: '101', author: { id: '3' } });
  await settle();
  p.emit({ id: '102', author: { id: '4' } });
  await p.calls.commands.foxyauto('desligar', ctx);
  complete({ ok: true, status: 200, json: () => ({ choices: [{ message: { content: 'Teste' } }] }) });
  await settle();
  assert.equal(sent, 1);
  assert.equal(p.posts.length, 0);
});

test('reply reconhece uma mensagem publicada pela Foxy e leva a resposta anterior ao modelo', async () => {
  const values = new Map([['autoReplyPreferences', {
    channels: [], globalAccounts: ['1'], contextAccounts: [],
  }]]);
  const p = autoAi(values);
  p.phoenix.discord.post = async (route, body) => {
    p.posts.push({ route, body });
    return { ok: true, json: () => ({ id: '900' }) };
  };
  p.emit({ id: '100' });
  await settle();
  assert.equal(values.get('autoReplyMessageIds')[0].id, '900');
  p.emit({
    id: '101', type: 19, content: 'Pode explicar melhor?',
    message_reference: { message_id: '900', channel_id: '2' },
    referenced_message: { id: '900', channel_id: '2', author: { id: '1' }, content: 'Resposta simulada' },
  });
  p.emit({
    id: '102', channel_id: '3', type: 19, content: 'Pode explicar melhor?',
    message_reference: { message_id: '900', channel_id: '2' },
  });
  await settle();
  assert.equal(p.posts.length, 2);
  assert.equal(p.posts[1].body.message_reference.message_id, '101');
  const input = JSON.parse(p.calls.fetch[1].req.body.messages[1].content);
  assert.equal(input.resposta_anterior_da_foxy, 'Resposta simulada');
  assert.equal(input.mensagem_atual, 'Pode explicar melhor?');
});

test('modo só reagir usa a escolha da IA sem publicar mensagem de texto', async () => {
  const p = autoAi(new Map([['autoReplyPreferences', {
    globalAccounts: ['1'], feedback: [{ account: '1', reaction: 'reaction-only', mention: false }],
  }]]));
  const reactions = [];
  p.phoenix.discord.put = async route => { reactions.push(route); return { ok: true }; };
  p.phoenix.fetch = async () => ({ ok: true, json: () => ({
    choices: [{ message: { content: '{"resposta":"Essa fala deve ser descartada","reacao":"🎉"}' } }],
  }) });
  p.emit({ content: 'Foxy, passei!' });
  await settle();
  assert.equal(p.posts.length, 0);
  assert.deepEqual(reactions, [`/channels/2/messages/100/reactions/${encodeURIComponent('🎉')}/@me`]);
});

test('reação espontânea precisa ser ligada no chat e funciona sem chamar Foxy ou usar NVIDIA', async () => {
  const p = autoAi();
  const reactions = [];
  p.settings.nvidiaKey = '';
  p.phoenix.discord.put = async route => { reactions.push(route); return { ok: true }; };
  p.emit({ content: 'Consegui!' });
  await settle();
  assert.equal(reactions.length, 0);
  await p.calls.commands.foxyajustesauto('2');
  p.calls.pages.at(-1).sections.flatMap(section => section.buttons ?? [])
    .find(button => button.label === 'Ligar reações neste chat').onPress();
  await settle();
  p.emit({ id: '101', channel_id: '3', content: 'Consegui!' });
  p.emit({ id: '102', content: 'Mesa de madeira' });
  p.emit({ id: '103', content: 'Consegui!' });
  p.emit({ id: '104', author: { id: '4' }, content: 'kkkk' });
  await settle();
  assert.deepEqual(reactions, [`/channels/2/messages/103/reactions/${encodeURIComponent('🎉')}/@me`]);
  assert.equal(p.calls.fetch.length, 0);
  assert.equal(p.posts.length, 0);
});

test('reply a uma mensagem da conta ativa funciona sem histórico da Foxy ou palavra de gatilho', async () => {
  const p = autoAi(new Map([['autoReplyPreferences', { globalAccounts: ['1'] }]]));
  p.emit({
    type: 19,
    content: 'Pode me explicar?',
    referenced_message: { id: '81', channel_id: '2', author: { id: '1' }, content: 'Minha mensagem manual' },
  });
  await settle();
  assert.equal(p.posts[0].body.message_reference.message_id, '100');
  assert.equal(p.calls.fetch[0].req.body.messages.at(-1).content, 'Pode me explicar?');
});

test('reply sem mensagem incorporada consulta a original somente no chat habilitado', async () => {
  const p = autoAi(new Map([['autoReplyPreferences', { channels: [{ account: '1', channel: '2' }] }]]));
  const reads = [];
  p.phoenix.discord.get = async route => {
    reads.push(route);
    return { ok: true, json: () => ({ id: '80', channel_id: '2', author: { id: '1' } }) };
  };
  const reply = {
    type: 19, content: 'E aí?',
    message_reference: { message_id: '80', channel_id: '2' },
  };
  p.emit({ ...reply, id: '101', channel_id: '7', message_reference: { message_id: '80', channel_id: '7' } });
  p.emit(reply);
  await settle();
  assert.deepEqual(reads, ['/channels/2/messages/80']);
  assert.equal(p.calls.fetch.length, 1);
  assert.equal(p.posts[0].route, '/channels/2/messages');
});

test('reply a outra pessoa ou encaminhamento não envia consulta à NVIDIA', async () => {
  const p = autoAi(new Map([['autoReplyPreferences', { globalAccounts: ['1', '7'] }]]));
  p.emit({
    type: 19, content: 'Faz sentido',
    referenced_message: { id: '83', channel_id: '2', author: { id: '7' } },
  });
  p.emit({
    id: '101', type: 19, content: 'Encaminhando',
    message_reference: { message_id: '84', channel_id: '2', type: 1 },
    referenced_message: { id: '84', channel_id: '2', author: { id: '1' } },
  });
  await settle();
  assert.equal(p.calls.fetch.length, 0);
  assert.equal(p.posts.length, 0);
});

test('trocar de conta durante a leitura do reply impede envio à NVIDIA', async () => {
  const p = autoAi(new Map([['autoReplyPreferences', { globalAccounts: ['1'] }]]));
  let finish;
  p.phoenix.discord.get = () => new Promise(resolve => { finish = resolve; });
  p.emit({ type: 19, content: 'Oi', message_reference: { message_id: '80', channel_id: '2' } });
  await settle();
  p.account('7');
  finish({ ok: true, json: () => ({ id: '80', channel_id: '2', author: { id: '1' } }) });
  await settle();
  assert.equal(p.calls.fetch.length, 0);
  assert.equal(p.posts.length, 0);
});

test('HTTP 400 no chat tenta um formato compatível e o reutiliza quando funciona', async () => {
  const p = ai();
  p.settings.nvidiaModel = 'nvidia/nemotron-3.5-bolt-e4b';
  p.phoenix.fetch = async (url, req) => {
    p.calls.fetch.push({ url, req });
    const body = req.body;
    if (body.chat_template_kwargs || body.messages[0].role === 'system') {
      return { ok: false, status: 400 };
    }
    return { ok: true, status: 200, json: () => ({ choices: [{ message: { content: 'Tudo certo!' } }] }) };
  };
  await p.calls.commands.foxyai('Olá, Foxy', ctx);
  await p.calls.commands.foxyai('Segunda pergunta', ctx);
  assert.equal(p.calls.fetch.length, 4);
  const [original, withSystem, compatible, reused] = p.calls.fetch.map(call => call.req.body);
  assert.equal(original.messages[0].role, 'system');
  assert.equal(withSystem.messages[0].role, 'system');
  assert.equal(withSystem.chat_template_kwargs, undefined);
  assert.equal(compatible.model, original.model);
  for (const request of [compatible, reused]) {
    assert.equal(request.chat_template_kwargs, undefined);
    assert.equal(request.messages.length, 1);
    assert.equal(request.messages[0].role, 'user');
  }
  assert.match(compatible.messages[0].content, /Olá, Foxy/);
  assert.match(reused.messages[0].content, /Segunda pergunta/);
  assert.deepEqual(p.calls.copies, ['Tudo certo!', 'Tudo certo!']);
});

test('HTTP 400 repetido oferece escolher modelo e oculta a resposta bruta', async () => {
  const p = ai();
  p.phoenix.fetch = async (url, req) => {
    p.calls.fetch.push({ url, req });
    return { ok: false, status: 400, json: () => { throw Error('corpo privado'); } };
  };
  p.answers.push(0, 1);
  await p.calls.commands.foxyai('Pergunta', ctx);
  assert.equal(p.calls.fetch.length, 2);
  assert.match(p.calls.sheets[0].text, /HTTP 400.*compatibilidade/);
  assert.equal(p.calls.sheets[0].options[0], 'Escolher modelo');
  assert.equal(p.settings.nvidiaModel, 'nvidia/nemotron-3.5-lightning-30b-a3b');
});

test('trocar a chave enquanto aguarda o erro cancela a tentativa compatível', async () => {
  const p = ai();
  let finish;
  p.phoenix.fetch = (url, req) => {
    p.calls.fetch.push({ url, req });
    return new Promise(resolve => { finish = resolve; });
  };
  const pending = p.calls.commands.foxyai('Pergunta', ctx);
  await settle();
  p.settings.nvidiaKey = 'fake-new-key';
  p.schema.nvidiaKey.onChange();
  finish({ ok: false, status: 400 });
  await pending;
  assert.equal(p.calls.fetch.length, 1);
  assert.equal(p.calls.sheets.length, 0);
});

test('reply com HTTP 400 tenta o formato compatível e publica uma única resposta', async () => {
  const p = autoAi(new Map([['autoReplyPreferences', { globalAccounts: ['1'] }]]));
  p.phoenix.fetch = async (url, req) => {
    p.calls.fetch.push({ url, req });
    if (p.calls.fetch.length === 1) return { ok: false, status: 400 };
    return { ok: true, status: 200, json: () => ({ choices: [{ message: { content: 'Claro!' } }] }) };
  };
  p.emit({ type: 19, content: 'Me ajuda?',
    referenced_message: { id: '81', channel_id: '2', author: { id: '1' } },
  });
  await settle();
  assert.equal(p.calls.fetch.length, 2);
  assert.match(p.calls.fetch[1].req.body.messages[0].content, /Configuração de estilo/);
  assert.equal(p.calls.fetch[1].req.body.messages[1].content, 'Me ajuda?');
  assert.equal(p.posts.length, 1);
  assert.equal(p.posts[0].body.message_reference.message_id, '100');
});

test('cartão Foxy mostra prévia e guarda texto e foto juntos no único salvar', async () => {
  const values = new Map(), previews = [];
  const p = load('foxy-center', { storage: { get: key => values.get(key), set: (key, value) => values.set(key, value) } });
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jBFsAAAAASUVORK5CYII=';
  let render;
  p.phoenix.ui.openPage = page => { p.calls.pages.push(page); return { close() {}, updatePreview: (...parts) => previews.push(parts) }; };
  p.phoenix.ui.addProfileTab = options => { render = options.render; return () => {}; };
  p.phoenix.ui.foxyPickPhoto = async () => new Uint8Array(Buffer.from(png, 'base64'));
  p.schema.activity.onPress();
  const fields = p.calls.pages.at(-1).sections;
  const button = label => fields.flatMap(section => section.buttons ?? []).find(button => button.label === label);
  assert.equal(fields.at(-1).type, 'preview');
  fields.find(section => section.title === 'Nome da atividade').onChange('Sessão de música');
  assert.match(previews.at(-1)[0], /Sessão de música/);
  button('Imagens').onPress();
  const imageButton = label => p.calls.pages.at(-1).sections.flatMap(section => section.buttons ?? [])
    .find(button => button.label === label);
  imageButton('Escolher capa').onPress();
  await settle();
  const uri = 'data:image/png;base64,' + png;
  assert.equal(previews.at(-1)[1], uri);
  assert.equal(values.size, 0);
  assert.equal(render, undefined);
  button('Mostrar ou ocultar').onPress();
  button('Salvar atividade').onPress();
  assert.equal(values.get('activityCard').cover, uri);
  assert.equal(render({ userId: '1', currentUserId: '1' })[0].images[0], uri);
  assert.equal(render({ userId: '2', currentUserId: '1' }).length, 0);
  imageButton('Remover capa').onPress();
  assert.equal(values.get('activityCard').cover, uri);
  button('Salvar atividade').onPress();
  assert.equal(render({ userId: '1', currentUserId: '1' })[0].images, undefined);
});

test('prompt é salvo pelo editor e usado na conversa', async () => {
  const p = ai();
  await p.calls.commands.foxyprompt();
  const fields = p.calls.pages.at(-1).sections;
  fields.find(section => section.type === 'input').onChange('Fale com frases curtas.');
  fields.flatMap(section => section.buttons ?? []).find(button => button.label === 'Salvar prompt').onPress();
  await p.calls.commands.foxyai('Oi', ctx);
  assert.match(p.calls.fetch[0].req.body.messages[0].content, /Fale com frases curtas/);
});

test('a Foxy aplica o prompt salvo em replies e preserva o papel de sistema no NVIDIA', async () => {
  const p = autoAi(new Map([['autoReplyPreferences', { globalAccounts: ['1'] }]]));
  p.settings.prompt = 'Answer in English, using one short sentence.';
  p.phoenix.fetch = async (url, req) => {
    p.calls.fetch.push({ url, req });
    return req.body.chat_template_kwargs ? { ok: false, status: 400 }
      : { ok: true, status: 200, json: () => ({ choices: [{ message: { content: 'Here is the answer.' } }] }) };
  };
  p.emit();
  await settle();
  p.emit({ id: '101', author: { id: '4' } });
  await settle();
  assert.equal(p.calls.fetch.length, 3);
  for (const { req } of p.calls.fetch.slice(1)) {
    assert.equal(req.body.chat_template_kwargs, undefined);
    assert.equal(req.body.messages[0].role, 'system');
    assert.match(req.body.messages[0].content, /Answer in English/);
    assert.doesNotMatch(req.body.messages[0].content, /português brasileiro/);
  }
});

test('dono chama Foxy num reply e a resposta é publicada na mensagem citada com até três referências', async () => {
  const p = autoAi(new Map([['autoReplyPreferences', { globalAccounts: ['1'] }]]));
  const reads = [];
  const cited = (id, parent, username, content) => ({
    id, channel_id: '2', type: 19, author: { id: '4', username }, content,
    message_reference: { message_id: parent, channel_id: '2' },
  });
  const chain = new Map([
    ['97', cited('97', '96', 'Bia', 'trecho 2')],
    ['96', cited('96', '95', 'Caio', 'trecho 3')],
  ]);
  p.phoenix.discord.get = async route => {
    reads.push(route);
    return { ok: true, json: () => chain.get(route.split('/').at(-1)) };
  };
  p.emit({
    author: { id: '1', username: 'Dono' }, type: 19, content: 'Foxy, responda essa pra mim',
    referenced_message: cited('98', '97', 'Ana', 'Qual é a hora da partida?'),
  });
  await settle();
  assert.deepEqual(reads, ['/channels/2/messages/97', '/channels/2/messages/96']);
  const body = JSON.parse(p.calls.fetch[0].req.body.messages[1].content);
  assert.deepEqual(body.mensagens_citadas_da_mais_proxima_para_a_mais_antiga.map(part => part.autor), ['Ana', 'Bia', 'Caio']);
  assert.match(body.mensagem_atual, /responda essa/);
  assert.equal(p.posts[0].body.message_reference.message_id, '98');
});

test('uma pessoa que cita outra e chama Foxy envia a referência, mas a cadeia não sai do canal', async () => {
  const p = autoAi(new Map([['autoReplyPreferences', { globalAccounts: ['1'] }]]));
  p.phoenix.discord.get = async () => assert.fail('Nenhuma consulta de mensagem em outro canal');
  p.emit({ type: 19, content: 'Foxy, explique o reply', referenced_message: {
    id: '99', channel_id: '2', author: { id: '4', username: 'Bia' }, content: 'As reuniões são às 15h.', type: 19,
    message_reference: { message_id: '98', channel_id: '7' },
  } });
  await settle();
  const context = JSON.parse(p.calls.fetch[0].req.body.messages[1].content);
  assert.deepEqual(context.mensagens_citadas_da_mais_proxima_para_a_mais_antiga,
    [{ autor: 'Bia', texto: 'As reuniões são às 15h.' }]);
  assert.equal(p.posts[0].body.message_reference.message_id, '100');
});

test('respostas espontâneas são restritas ao canal, espaçadas e não reprocessam a própria mensagem', async () => {
  const settings = new Map([['autoReplyPreferences', {
    globalAccounts: ['1'], spontaneousChannels: [{ account: '1', channel: '2' }],
  }]]);
  const p = autoAi(settings);
  p.emit({ id: '101', content: 'Qual é a capital da Espanha?' });
  p.emit({ id: '102', channel_id: '7', guild_id: '8', content: 'Qual é a capital da Espanha?' });
  await settle();
  assert.equal(p.posts.length, 0);
  p.emit({ id: '103', guild_id: '8', content: 'Qual é a capital da Espanha?' });
  await settle();
  assert.match(p.posts[0].body.content, /^Foxy:/);
  assert.equal(p.posts[0].body.allowed_mentions.replied_user, false);
  p.emit({ id: '104', guild_id: '8', author: { id: '6' }, content: 'Quem escreveu Os Lusíadas?' });
  p.emit({ id: '105', guild_id: '8', author: { id: '1' }, type: 19, content: p.posts[0].body.content,
    referenced_message: { id: '103', channel_id: '2', author: { id: '3' }, content: 'Qual é a capital da Espanha?' } });
  await settle();
  assert.equal(p.posts.length, 1);
  assert.equal(p.calls.fetch.length, 1);
});

test('paletas Foxy Âmbar e Neblina mudam as cores usando o tema nativo', () => {
  const p = load('foxy-themes');
  p.settings.preset = 'amber';
  p.schema.preset.onChange();
  assert.match(p.calls.css.at(-1), /--accent-color: #FFAF78/);
  p.settings.preset = 'mist';
  p.schema.preset.onChange();
  assert.match(p.calls.css.at(-1), /--accent-color: #B9A7FF/);
});

test('contexto usa as dez mensagens mais recentes com autores em ordem cronológica', async () => {
  const p = autoAi(new Map([['autoReplyPreferences', { globalAccounts: ['1'], contextAccounts: ['1'] }]]));
  const rows = Array.from({ length: 12 }, (_, index) => ({
    id: String(99 - index), channel_id: '2', type: 0, flags: 0,
    content: `Mensagem ${99 - index}`, author: { id: '2', username: `Conta ${99 - index}` },
  }));
  p.phoenix.discord.get = async () => ({ ok: true, json: () => rows });
  p.emit({ author: { id: '4', username: 'Jo' } });
  await settle();
  const input = JSON.parse(p.calls.fetch[0].req.body.messages.at(-1).content);
  assert.equal(input.autor_atual, 'Jo');
  assert.equal(input.trechos_anteriores.length, 10);
  assert.equal(input.trechos_anteriores[0].autor, 'Conta 90');
  assert.equal(input.trechos_anteriores[9].autor, 'Conta 99');
});

test('exporta configuração do Kizzy com dois botões, horário, grupo e imagens públicas', async () => {
  const p = load('foxy-center');
  let data;
  const values = ['1700000000000', '1700000100000'];
  p.phoenix.ui.foxyShareActivity = async json => { data = JSON.parse(json); return true; };
  p.phoenix.ui.foxyPickActivityDate = async () => new Uint8Array(Buffer.from(values.shift()));
  p.schema.activity.onPress();
  const main = p.calls.pages.at(-1).sections;
  const press = (sections, label) => sections.flatMap(section => section.buttons ?? [])
    .find(button => button.label === label).onPress();
  const set = (sections, title, value) => sections.find(section => section.title === title).onChange(value);
  set(main, 'Nome da atividade', 'Noite de jogos');
  press(main, 'Escolher início');
  await settle();
  press(main, 'Escolher término');
  await settle();
  press(main, 'Botões e links');
  let sub = p.calls.pages.at(-1).sections;
  set(sub, 'Nome do primeiro botão', 'Entrar');
  set(sub, 'Link do primeiro botão', 'https://example.test/join');
  set(sub, 'Nome do segundo botão', 'Agenda');
  set(sub, 'Link do segundo botão', 'https://example.test/agenda');
  press(sub, 'Voltar ao editor');
  press(main, 'Imagens');
  sub = p.calls.pages.at(-1).sections;
  set(sub, 'Capa pública · link opcional', 'https://example.test/cover.png');
  press(sub, 'Voltar ao editor');
  press(main, 'Mais opções');
  sub = p.calls.pages.at(-1).sections;
  set(sub, 'Pessoas no grupo', '2');
  set(sub, 'Capacidade do grupo', '4');
  press(sub, 'Voltar ao editor');
  press(main, 'Exportar configuração JSON');
  await settle();
  assert.equal(data.name, 'Noite de jogos');
  assert.equal(data.type, '0');
  assert.equal(data.button2link, 'https://example.test/agenda');
  assert.equal(data.timestampsStart, '1700000000000');
  assert.equal(data.timestampsStop, '1700000100000');
  assert.equal(data.partyMaxSize, '4');
  assert.equal(data.largeImg, 'https://example.test/cover.png');
});

test('calendário usa o início salvo, preserva rascunho no cancelamento e rejeita término antes do início', async () => {
  const old = { enabled: false, title: 'Sessão', kind: 'Jogando', started: 0,
    details: '', state: '', link: '', cover: '', icon: '', rpc: { startedAt: '1700000100000' } };
  const storage = new Map([['activityCard', old]]);
  const p = load('foxy-center', { storage: { get: key => storage.get(key), set: (key, value) => storage.set(key, value) } });
  const initialTimes = [];
  let result = null;
  p.phoenix.ui.foxyPickActivityDate = async initial => { initialTimes.push(initial); return result; };
  p.schema.activity.onPress();
  const actions = p.calls.pages.at(-1).sections.flatMap(section => section.buttons ?? []);
  const press = label => actions.find(button => button.label === label).onPress();
  press('Escolher início');
  await settle();
  assert.deepEqual(initialTimes, [1700000100000]);
  press('Salvar atividade');
  assert.equal(storage.get('activityCard').rpc.startedAt, '1700000100000');
  result = new Uint8Array(Buffer.from('1700000000000'));
  press('Escolher término');
  await settle();
  press('Salvar atividade');
  assert.match(p.calls.toast.at(-1), /término precisa ser depois/);
  assert.equal(storage.get('activityCard').rpc.endsAt, '');
});

test('importar arquivo do Kizzy atualiza o rascunho e mantém texto UTF-8', async () => {
  const values = new Map();
  const p = load('foxy-center', { storage: { get: key => values.get(key), set: (key, value) => values.set(key, value) } });
  p.phoenix.ui.foxyPickPhoto = async () => new Uint8Array(Buffer.from(JSON.stringify({
    name: 'Música à noite', type: '2', button1: 'Abrir', button1link: 'https://example.test/music',
  })));
  p.schema.activity.onPress();
  p.calls.pages.at(-1).sections.flatMap(section => section.buttons ?? [])
    .find(button => button.label === 'Importar configuração JSON').onPress();
  await settle();
  const fields = p.calls.pages.at(-1).sections;
  assert.equal(fields.find(section => section.title === 'Nome da atividade').value, 'Música à noite');
  assert.match(fields.at(-1).text, /Ouvindo/);
  assert.equal(values.size, 0);
  fields.flatMap(section => section.buttons ?? []).find(button => button.label === 'Salvar atividade').onPress();
  assert.equal(values.get('activityCard').title, 'Música à noite');
});

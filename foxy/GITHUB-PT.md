# Compilar o FoxyCord 0.6.3 Alpha pelo GitHub

## Enviar o código

1. Crie um repositório privado vazio chamado `FoxyCord`, sem README inicial.
2. Extraia o ZIP. A raiz do repositório deve conter `Cargo.toml`, `flake.nix`, `.github/workflows/build-foxycord.yml`, `foxy/`, `plugins/` e `crates/`. Não envie apenas o ZIP nem uma pasta intermediária. O gerenciador de arquivos precisa mostrar pastas ocultas. O upload web do GitHub limita o número de arquivos; prefira Git ou GitHub Desktop.
3. Pelo Git (em um computador ou ambiente que tenha Git):

```sh
git init -b main
git add .
git commit -m "FoxyCord Android: CI inicial"
git remote add origin https://github.com/SEU_USUARIO/FoxyCord.git
git push -u origin main
```

Não coloque chaves NVIDIA, tokens de acesso ou chaves de assinatura no repositório. O `.gitignore` inclui os fontes necessários e exclui APKs, keystores e saídas. A licença e os créditos do Sunbird foram preservados.

## Executar

1. No repositório abra **Actions**. Se necessário, habilite Actions nas configurações do repositório.
2. Selecione **Build FoxyCord Android** e **Run workflow** (branch `main`).
3. Mantenha `patch_apk` marcado e confirme. Desmarque apenas se desejar os binários do runtime e patcher, sem APK.
4. Quando as etapas terminarem com sucesso, abra o run e baixe **FoxyCord-Android-ARM64** na seção Artifacts. Dentro estarão `FoxyCord-0.6.3-alpha.apk`, `SHA256SUMS.txt` e `build-info.txt`.

O GitHub instala Node/TypeScript e usa o ambiente Nix do upstream, com Rust, SDK e NDK. O workflow testa os seis plugins antes da compilação Android. O APK é construído para `com.foxycord.android` com ARM64. O manifesto atual fixa Phoenix 359204 (359.4 Alpha); não há seleção automática da última versão. Só use arquivos Phoenix a que você tenha acesso legítimo. O download do tracker pode falhar, e as verificações de hash, assinatura, esquema, locators e host impedem a produção de APK em caso de incompatibilidade. Para trocar de versão, é necessário atualizar e revisar o manifesto verificado e a compatibilidade do código; não basta trocar um número.

## Assinatura e atualizações

Sem configuração extra, o workflow usa uma chave descartável de teste criada no runner. O APK dessa execução pode ser instalado, se compatível, mas uma próxima execução terá outra assinatura. Para reinstalar outra build de teste pode ser necessário desinstalar a anterior, perdendo dados locais. Não use essa modalidade para distribuição.

Para builds que possam atualizar umas às outras, crie uma keystore própria e mantenha uma cópia segura. Use sempre a mesma chave. Em **Settings → Secrets and variables → Actions → New repository secret**, configure:

| Secret | Conteúdo |
|---|---|
| `FOXY_KEYSTORE_BASE64` | Conteúdo da keystore codificado em Base64, sem quebras de linha |
| `FOXY_STORE_PASSWORD` | Senha da keystore |
| `FOXY_KEY_ALIAS` | Alias da chave |
| `FOXY_KEY_PASSWORD` | Senha da chave |

Os quatro secrets devem ser informados juntos. Não envie a keystore para GitHub como arquivo e não exponha senhas em logs. O `apksigner` usa variáveis de ambiente; o arquivo temporário é removido ao final. A chave pública de teste do upstream continua no código porque o patcher depende dela internamente, mas o APK final da CI é assinado novamente com a chave própria ou descartável. A primeira instalação de uma versão assinada com chave nova não substitui uma instalação antiga assinada com outra chave. A chave NVIDIA é configurada no app depois, não no workflow.

## Falhas comuns

- `plugins` falhou: abra o log dos testes e do TypeScript; não pule a etapa.
- `android` falhou no Nix/Cargo: confira a etapa e os erros completos de dependências ou compilação Rust.
- `Verify Phoenix and generate signed APK` falhou: examine download, certificado, SHA-256, sigscan ou schema. Não desative os controles para forçar um APK.
- `INSTALL_FAILED_UPDATE_INCOMPATIBLE`: a chave de assinatura não é a mesma da instalação anterior.
- APK fecha ou não inicia: a compatibilidade no aparelho ainda precisa de teste. Não aplique atualizações do Sunbird original a este fork.

Os workflows antigos do upstream estão arquivados em `.github/upstream-workflows/` e não executam neste fork. A build nativa e o GitHub Actions não foram executados no ambiente desta entrega. Foram executados apenas os testes dos plugins, do plano de manifesto e checagens estáticas de scripts, YAML e inclusão pelo Git. O uso de cliente modificado pode violar os termos do Discord.

//! The main page, with its update and debug sections, and the install page.

use phoenix_runtime::{
   Control,
   PluginInfo,
   update::Catalog,
};
use phoenix_ui_mobile::{
   Prop,
   prop,
   templates,
};
use phoenix_wire::Value;

use crate::settings::{
   Field,
   ICON_CONSOLE,
   ICON_FILE,
   ICON_PLUGIN,
   ICON_RELOAD,
   ICON_THEMES,
   Press,
   cards::{
      BLURPLE,
      GREEN,
      RED,
      badge,
      bar,
      card,
      column,
      divider,
      grow,
      heading,
      label,
      line,
      pill,
      row,
   },
   console::log_line,
   plugin::display_name,
   rows::{
      InputKind,
      button_row,
      section,
      switch_row,
      text_field,
      value_row,
   },
   theme::Color,
   tree::{
      Tree,
      text,
   },
};

fn foxy_actions(plugins: &[PluginInfo]) -> Vec<Tree> {
   [
      ("foxy-center", "panel", "Abrir central Foxy", ICON_PLUGIN),
      ("foxy-ai", "assistantPage", "Abrir assistente", ICON_CONSOLE),
      ("foxy-ai", "setup", "Configurar NVIDIA", ICON_CONSOLE),
      ("foxy-ai", "autoPage", "Respostas automáticas", ICON_PLUGIN),
      ("foxy-ai", "promptPage", "Editar prompt da IA", ICON_CONSOLE),
      ("foxy-tools", "reactionConfig", "Configurar reações", ICON_PLUGIN),
      ("foxy-themes", "palette", "Trocar paleta", ICON_THEMES),
      ("foxy-audio", "open", "Escolher áudio WAV", ICON_FILE),
   ]
   .into_iter()
   .filter_map(|(owner, key, label, icon)| {
      let (index, plugin) = plugins.iter().enumerate().find(|(_, plugin)| plugin.name == owner)?;
      if !plugin.state.supported() {
         return None;
      }
      let press = plugin
         .settings
         .iter()
         .position(|setting| setting.key == key && matches!(setting.control, Control::Button))
         .map_or(Press::OpenPlugin(index), |setting| Press::Setting(index, setting));
      Some(button_row(label, icon, Some(press), true))
   })
   .collect()
}

pub fn main_sections(plugins: &[PluginInfo]) -> Vec<Tree> {
   let rows = if plugins.is_empty() {
      vec![button_row("Nenhum plugin encontrado", ICON_PLUGIN, None, false)]
   } else {
      plugins
         .iter()
         .enumerate()
         .map(|(index, plugin)| {
            if !plugin.state.supported() {
               return button_row(
                  &format!("{} (incompatível)", display_name(&plugin.name)),
                  ICON_PLUGIN,
                  Some(Press::OpenPlugin(index)),
                  true,
               );
            }
            let subtitle = plugin
               .state
               .error()
               .map(|error| format!("Falha: {error}"))
               .or_else(|| plugin.header.description.clone());
            switch_row(
               Some(ICON_PLUGIN),
               display_name(&plugin.name),
               subtitle.as_deref(),
               plugin.state.is_on(),
               Press::OpenPlugin(index),
               Press::Toggle(index),
            )
         })
         .collect()
   };
   let enabled = plugins.iter().filter(|plugin| plugin.state.is_on()).count();
   let catalog_link = section("", vec![button_row(
      "Catálogo Sunbird · instalar plugins",
      ICON_PLUGIN,
      Some(Press::OpenInstall),
      true,
   )]);
   let actions = section("Ferramentas", vec![
      button_row(
         "Verificar atualizações",
         ICON_RELOAD,
         Some(Press::CheckUpdates),
         true,
      ),
      button_row("Temas", ICON_THEMES, Some(Press::OpenThemes), true),
      button_row("Console", ICON_CONSOLE, Some(Press::OpenConsole), true),
   ]);
   let shortcuts = foxy_actions(plugins);
   (!shortcuts.is_empty()).then(|| section("Atalhos Foxy", shortcuts))
      .into_iter()
      .chain([catalog_link, section("Plugins instalados", rows), actions])
      .chain(updates_section())
      .chain(channel_section())
      .chain([
         debug_section(),
         section("Sobre", vec![
            value_row("Versão", phoenix_runtime::update::VERSION),
            value_row("Ambiente de execução", "rquickjs"),
            value_row("Integração com eventos", "Registro de eventos"),
            // iOS hooks nothing inline: it swaps the bridge's vtable slots.
            value_row(
               "Biblioteca de integração",
               if cfg!(target_os = "ios") {
                  "Tabela de funções"
               } else {
                  "ShadowHook"
               },
            ),
            value_row("Ativos", &format!("{enabled} de {}", plugins.len())),
         ]),
      ])
      .collect()
}

/// One card for what can update: Sunbird and its plugins, and on Android
/// Discord itself.
fn updates_section() -> Option<Tree> {
   let mut items = sunbird_item().into_iter().collect::<Vec<_>>();
   if let Some(discord) = discord_item() {
      if !items.is_empty() {
         items.push(divider());
      }
      items.push(discord);
   }
   if items.is_empty() {
      return None;
   }
   let mut header = Tree::from_template(&templates().header);
   header.set(Prop::TEXT, Some(text("Atualizações")));
   Some(column(0.0, vec![header, card(items)]))
}

fn sunbird_item() -> Option<Tree> {
   let found = phoenix_runtime::update::found();
   let status = phoenix_runtime::update::status();
   let busy = phoenix_runtime::update::busy();
   let Some(update) = found else {
      // The line can be a success or a failure, so it gets the old warning
      // color under a neutral heading.
      let status = status?;
      return Some(column(12.0, vec![
         heading(
            badge(Color::Muted.argb(), 44.0, ICON_RELOAD),
            "Sunbird",
            phoenix_runtime::update::VERSION,
            None,
         ),
         line(&status, Color::Warn.argb()),
      ]));
   };
   let title = update.loader.as_ref().map_or_else(
      || "Atualizações de plugins".to_owned(),
      |version| format!("Sunbird {version}"),
   );
   // The IPA is signed, so iOS takes a new loader only from a reinstall.
   let reinstall = cfg!(target_os = "ios") && update.loader.is_some();
   let subtitle = if busy {
      status.unwrap_or_else(|| "Atualizando…".to_owned())
   } else if reinstall {
      "Gere um novo IPA no site e instale sobre esta versão".to_owned()
   } else {
      let plugins = summary(&update.plugins);
      match (&update.loader, plugins) {
         (Some(_), Some(plugins)) => format!("Novo carregador. {plugins}"),
         (Some(_), None) => "Novo carregador disponível para instalação".to_owned(),
         (None, plugins) => plugins.unwrap_or_default(),
      }
   };
   let trailing = if busy {
      label("Atualizando", 14.0, 700, BLURPLE)
   } else if reinstall {
      pill("Site", Press::OpenSite)
   } else {
      pill("Atualizar", Press::ApplyUpdate)
   };
   let mut kids = vec![heading(
      badge(GREEN, 44.0, ICON_RELOAD),
      &title,
      &subtitle,
      Some(trailing),
   )];
   // Plugins update in place, so the site's full download is only for a
   // loader.
   if update.loader.is_some() && !busy && !reinstall {
      kids.push(row(8.0, vec![
         grow(label(
            "O pacote completo também está disponível no site",
            13.0,
            400,
            Color::Muted.argb(),
         )),
         pill("Site", Press::OpenSite),
      ]));
   }
   if let Some(status) = phoenix_runtime::update::status().filter(|_| !busy) {
      kids.push(line(&status, Color::Warn.argb()));
   }
   Some(column(12.0, kids))
}

/// The Stable/Prerelease switch. Android installs the other channel's loader
/// in-app; an iOS loader comes only with a new IPA from the site, which
/// patches stable, so iOS stays there.
fn channel_section() -> Option<Tree> {
   use phoenix_runtime::update::{
      self,
      Channel,
   };
   if !cfg!(target_os = "android") {
      return None;
   }
   let chosen = update::channel();
   let subtitle = match (chosen, Channel::of_build()) {
      (Channel::Stable, Channel::Stable) => {
         "Receba versões de teste do Sunbird antes da versão estável. Elas podem apresentar falhas."
      },
      (Channel::Prerelease, Channel::Prerelease) => {
         "Canal de teste ativo. Desative e toque em Atualizar para voltar ao canal estável."
      },
      (Channel::Prerelease, Channel::Stable) => {
         "Toque em Atualizar para instalar o carregador de teste."
      },
      (Channel::Stable, Channel::Prerelease) => "Toque em Atualizar para voltar ao carregador estável.",
   };
   Some(section("Canal de atualização", vec![switch_row(
      None,
      "Versões de teste",
      Some(subtitle),
      chosen == Channel::Prerelease,
      Press::ToggleChannel,
      Press::ToggleChannel,
   )]))
}

/// "a, b and 3 more have updates".
fn summary(plugins: &[String]) -> Option<String> {
   match plugins {
      [] => None,
      [one] => Some(format!("{one} tem uma atualização")),
      [first, second] => Some(format!("{first} e {second} têm atualizações")),
      [first, second, rest @ ..] => {
         Some(format!(
            "{first}, {second} e mais {} têm atualizações",
            rest.len()
         ))
      },
   }
}

/// Discord's own update, with its progress while it runs.
fn discord_item() -> Option<Tree> {
   #[cfg(target_os = "android")]
   {
      use crate::discord_update::State;
      let (title, subtitle, progress, pill_text) = match crate::discord_update::state() {
         State::Current => return None,
         State::Available(build) => {
            (
               format!("Discord {}", build.version_name),
               format!(
                  "Verificado para Sunbird \u{00B7} {} MB",
                  crate::discord_update::download_size(&build) >> 20
               ),
               None,
               "Ver",
            )
         },
         State::Running(build, progress) => {
            let step = progress
               .steps
               .get(progress.at)
               .map_or_default(|step| step.label.clone());
            (
               format!("Discord {}", build.version_name),
               format!("{step} \u{00B7} {}%", progress.percent()),
               Some(progress.fraction()),
               "Ver",
            )
         },
         State::Failed { build, .. } => {
            (
               format!("Discord {}", build.version_name),
               "A atualização falhou".to_owned(),
               None,
               "Tentar novamente",
            )
         },
         State::Handed(build) => {
            (
               format!("Discord {}", build.version_name),
               "Pronto para instalar".to_owned(),
               None,
               "Instalar",
            )
         },
      };
      let mut kids = vec![heading(
         badge(BLURPLE, 44.0, ICON_RELOAD),
         &title,
         &subtitle,
         Some(pill(pill_text, Press::OpenDiscordUpdate)),
      )];
      kids.extend(progress.map(|fraction| bar(fraction, 6.0, BLURPLE)));
      Some(column(12.0, kids))
   }
   #[cfg(not(target_os = "android"))]
   None
}

/// The site's plugins, each with an Install button, or Uninstall once
/// downloaded. One bundled in the APK cannot go.
fn listed_rows(plugins: &[PluginInfo], installing: &[String]) -> Vec<Tree> {
   let listed = match phoenix_runtime::update::catalog() {
      Catalog::Unfetched | Catalog::Loading => {
         return vec![button_row(
            "Carregando plugins…",
            ICON_PLUGIN,
            None,
            false,
         )];
      },
      Catalog::Failed(err) => {
         let mut line = log_line(&[(
            format!("Falha ao carregar os plugins: {err}"),
            Color::Error.argb(),
         )]);
         line.set(Prop::FONT_FAMILY, None);
         return vec![line];
      },
      Catalog::Loaded(listed) => listed,
   };
   listed
      .iter()
      .enumerate()
      .map(|(index, plugin)| {
         let present = plugins.iter().find(|other| other.name == plugin.name);
         if !plugin.platform.supported() || present.is_some_and(|other| !other.state.supported()) {
            return value_row(&plugin.name, "Incompatível");
         }
         let subtitle = plugin.warning.as_ref().map_or_else(
            || plugin.description.clone(),
            |warning| format!("{} \u{26A0} {warning}", plugin.description),
         );
         let trailing = match present {
            None if installing.contains(&plugin.name) => {
               label("Instalando…", 14.0, 600, Color::Muted.argb())
            },
            None => pill("Instalar", Press::Listed(index)),
            Some(other) if other.installed => {
               let mut button = pill("Desinstalar", Press::Listed(index));
               button.set(prop!("background"), Some(Value::I64(RED)));
               button.set(prop!("activeBackground"), Some(Value::I64(RED & 0xCCFF_FFFF)));
               button
            },
            Some(_) => label("Instalado", 14.0, 600, Color::Muted.argb()),
         };
         listed_row(&plugin.name, &subtitle, trailing)
      })
      .collect()
}

/// A switch row's layout with `trailing` in the switch's place.
fn listed_row(title: &str, subtitle: &str, trailing: Tree) -> Tree {
   let mut root = switch_row(
      Some(ICON_PLUGIN),
      title,
      Some(subtitle),
      false,
      Press::Back,
      Press::Back,
   );
   root.press = None;
   root.set(Prop::ACCESSIBILITY_CHECKED, None);
   root.set(Prop::ON, None);
   root.set(Prop::ROLE, None);
   if let Some(slot) = root.kids.first_mut().and_then(|row| row.kids.get_mut(2)) {
      *slot = trailing;
   }
   root
}

fn debug_section() -> Tree {
   let debug_rows = vec![
      switch_row(
         None,
         "Ferramentas internas do Discord",
         Some(if cfg!(target_os = "ios") {
            "Libera as ferramentas internas. Reinicie o Discord para aplicar."
         } else {
            "Libera configurações experimentais do Discord"
         }),
         phoenix_runtime::staff_enabled(),
         Press::ToggleStaff,
         Press::ToggleStaff,
      ),
      switch_row(
         None,
         "Console remoto de depuração",
         Some(
            "Ativa o console em 127.0.0.1:4242 para registros e testes via ADB \
             (adb forward tcp:4242 tcp:4242)",
         ),
         phoenix_runtime::remote_shell_enabled(),
         Press::ToggleRemoteShell,
         Press::ToggleRemoteShell,
      ),
   ];
   section("Depuração", debug_rows)
}

pub fn install_sections(
   status: Option<&(String, i64)>,
   plugins: &[PluginInfo],
   installing: &[String],
) -> Vec<Tree> {
   let mut sections = vec![
      section("Catálogo Sunbird", listed_rows(plugins, installing)),
      section("Por link", vec![text_field(
         Field::Install,
         Some(ICON_PLUGIN),
         "https://example.com/plugin.js",
         "",
         InputKind::Text,
      )]),
      section("Por arquivo", vec![button_row(
         "Selecionar arquivo .js ou .wasm",
         ICON_FILE,
         Some(Press::PickFile),
         false,
      )]),
   ];
   if let Some((message, color)) = status {
      let mut line = log_line(&[(message.clone(), *color)]);
      line.set(Prop::FONT_FAMILY, None);
      line.set(Prop::FONT_SIZE, Some(Value::F64(14.0)));
      line.set(Prop::LINE_HEIGHT, Some(Value::F64(18.0)));
      sections.push(section("", vec![line]));
   }
   sections
}

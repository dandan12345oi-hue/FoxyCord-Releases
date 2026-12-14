//! A plugin's page: its switch, settings, actions and info.

use phoenix_runtime::{
   Control,
   PluginInfo,
   PluginState,
   permissions::Permission,
};

use crate::settings::{
   Field,
   ICON_CONSOLE,
   ICON_PLUGIN,
   ICON_RELOAD,
   ICON_UNINSTALL,
   Press,
   rows::{
      InputKind,
      button_row,
      danger,
      notice_section,
      section,
      select_row,
      switch_row,
      text_field,
      value_row,
   },
   tree::Tree,
};

pub(super) fn display_name(name: &str) -> &str {
   match name {
      "foxy-center" => "Central FoxyCord",
      "foxy-themes" => "Temas Foxy",
      "foxy-audio" => "Voz e áudio",
      "foxy-ai" => "Assistente Foxy",
      "foxy-media" => "Mídia e arquivos",
      "foxy-tools" => "Ferramentas Foxy",
      _ => name,
   }
}

fn permission_text(permission: Permission) -> (&'static str, &'static str) {
   match permission {
      Permission::Gateway => ("Eventos da sessão", "Todos os eventos e o cache de mensagens"),
      Permission::Rewrite => ("Alteração de eventos", "Alterar ou descartar eventos recebidos"),
      Permission::GatewaySend => ("Envio de eventos", "Alterar ou descartar eventos enviados"),
      Permission::DiscordRead => ("Leitura na API do Discord", "Ler dados em seu nome"),
      Permission::DiscordWrite => ("Escrita na API do Discord", "Alterar dados em seu nome"),
      Permission::Http => ("Solicitações web", "Acessar qualquer servidor"),
      Permission::Messages => ("Mensagens", "Ler e editar conteúdo"),
      Permission::Hooks => ("Integração com o cliente", "Acesso completo"),
      Permission::Native => ("Código nativo", "Executar código próprio sem verificações"),
   }
}

pub fn plugin_sections(index: usize, plugin: &PluginInfo) -> Vec<Tree> {
   let (subtitle, status) = match &plugin.state {
      PluginState::Unsupported { .. } => (None, "Incompatível"),
      PluginState::Failed(error) => (Some(format!("Falha: {error}")), "com falha"),
      PluginState::On => (None, "ativo"),
      PluginState::Off => (None, "desativado"),
   };
   let (rows, fields) = setting_controls(index, plugin);
   let switch = if plugin.state.supported() {
      switch_row(
         Some(ICON_PLUGIN),
         "Ativado",
         subtitle.as_deref(),
         plugin.state.is_on(),
         Press::Toggle(index),
         Press::Toggle(index),
      )
   } else {
      value_row("Ativado", "Incompatível")
   };
   let mut sections = vec![section("", vec![switch])];
   if !rows.is_empty() {
      sections.push(section("Configurações", rows));
   }
   sections.extend(fields);
   // A wasm plugin is a compiled binary, with no source to edit.
   let mut actions = Vec::new();
   if !phoenix_runtime::runs_wasm(&plugin.name) {
      actions.push(button_row(
         "Editar código",
         ICON_CONSOLE,
         Some(Press::EditCode(index)),
         true,
      ));
   }
   if plugin.state.supported() {
      actions.push(button_row("Recarregar", ICON_RELOAD, Some(Press::Reload(index)), false));
   }
   if plugin.installed {
      actions.push(danger(button_row(
         "Desinstalar",
         ICON_UNINSTALL,
         Some(Press::Uninstall(index)),
         false,
      )));
   }
   if !actions.is_empty() {
      sections.push(section("", actions));
   }
   let mut info = vec![value_row("Identificador", &plugin.name)];
   for (label, value) in [
      ("Versão", &plugin.header.version),
      ("Autor", &plugin.header.author),
   ] {
      if let Some(value) = value {
         info.push(value_row(label, value));
      }
   }
   info.push(value_row("Estado", status));
   let permissions = if plugin.permissions.is_empty() {
      vec![value_row("Acesso", "Apenas suas configurações e seus arquivos")]
   } else {
      plugin
         .permissions
         .iter()
         .map(|&permission| {
            let (label, summary) = permission_text(permission);
            value_row(label, summary)
         })
         .collect()
   };
   sections.push(section("Permissões", permissions));
   sections.push(section("Informações", info));
   sections
}

fn setting_controls(index: usize, plugin: &PluginInfo) -> (Vec<Tree>, Vec<Tree>) {
   let mut rows = Vec::new();
   let mut fields = Vec::new();
   for (at, setting) in plugin.settings.iter().enumerate() {
      let press = Press::Setting(index, at);
      let description = setting.description.as_deref();
      let field = |value: &str, entry| {
         let input = text_field(
            Field::Setting(index, at),
            None,
            description.unwrap_or(""),
            value,
            entry,
         );
         section(&setting.title, vec![input])
      };
      match &setting.control {
         Control::Switch(on) => {
            rows.push(switch_row(
               None,
               &setting.title,
               description,
               *on,
               press,
               press,
            ));
         },
         Control::Button => {
            let mut row = button_row(&setting.title, ICON_PLUGIN, Some(press), false);
            if let Some(inner) = row.kids.first_mut() {
               inner.kids.remove(0);
            }
            rows.push(row);
         },
         Control::Notice { danger } => {
            fields.push(notice_section(
               &setting.title,
               description.unwrap_or(""),
               *danger,
            ));
         },
         Control::Text(current) => fields.push(field(current, InputKind::Text)),
         Control::Secret(current) => fields.push(field(current, InputKind::Secret)),
         Control::Number(number) => fields.push(field(&number.to_string(), InputKind::Number)),
         Control::Select { options, chosen } => {
            let rows = (0..)
               .zip(options)
               .map(|(option, choice)| {
                  select_row(
                     &choice.label,
                     choice.value == *chosen,
                     Press::Choose(index, at, option),
                  )
               })
               .collect();
            fields.push(section(&setting.title, rows));
         },
         Control::Multi { options, chosen } => {
            let rows = (0..)
               .zip(options)
               .map(|(option, choice)| {
                  select_row(
                     &choice.label,
                     chosen.contains(&choice.value),
                     Press::Choose(index, at, option),
                  )
               })
               .collect();
            fields.push(section(&setting.title, rows));
         },
      }
   }
   (rows, fields)
}

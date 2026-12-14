//! The Themes page, listing themes like plugins, each theme's own page, and
//! what theming can and cannot do on this build.

use phoenix_themes::{
   Param,
   ParamKind,
   Picked,
   mobile::Base,
};
use phoenix_ui_mobile::Prop;
use phoenix_wire::Value;
use serde_json::Value as JsonValue;

use crate::{
   settings::{
      Field,
      ICON_FILE,
      ICON_THEMES,
      Press,
      console::log_line,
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
   },
   themes::{
      self,
      Health,
      looks,
   },
};

const ICON_LINK: &str = "res://ic_mana_link_plus";
const ICON_DELETE: &str = "res://ic_mana_trash";

pub fn sections(status: Option<&(String, i64)>) -> Vec<Tree> {
   let listed = looks::list();
   let active = looks::active_file();
   let mut sections = health_notices(&themes::health());
   let rows = if listed.is_empty() {
      vec![button_row("Nenhum tema instalado", ICON_THEMES, None, false)]
   } else {
      listed
         .iter()
         .enumerate()
         .map(|(index, theme)| {
            let subtitle = theme
               .description
               .clone()
               .or_else(|| theme.author.as_ref().map(|author| format!("Por {author}")));
            switch_row(
               Some(ICON_THEMES),
               &theme.name,
               subtitle.as_deref(),
               active.as_deref() == Some(theme.file.as_str()),
               Press::OpenTheme(index),
               Press::ToggleTheme(index),
            )
         })
         .collect()
   };
   sections.push(section("Temas", rows));
   sections.push(section("Importar por link", vec![text_field(
      Field::ThemeUrl,
      Some(ICON_LINK),
      "https://.../name.theme.css",
      "",
      InputKind::Text,
   )]));
   sections.push(section("", vec![button_row(
      "Importar arquivo",
      ICON_FILE,
      Some(Press::PickTheme),
      false,
   )]));
   if let Some((message, color)) = status {
      let mut line = log_line(&[(message.clone(), *color)]);
      line.set(Prop::FONT_FAMILY, None);
      line.set(Prop::FONT_SIZE, Some(Value::F64(14.0)));
      line.set(Prop::LINE_HEIGHT, Some(Value::F64(18.0)));
      sections.push(section("", vec![line]));
   }
   sections
}

/// Theme `index`'s page: its switch, `@param` settings, delete and info.
pub fn theme_page(index: usize) -> (String, Vec<Tree>) {
   let Some(theme) = looks::list().into_iter().nth(index) else {
      return ("Tema".to_owned(), Vec::new());
   };
   let health = themes::health();
   let active = looks::active_file().as_deref() == Some(theme.file.as_str());
   let mut sections = if active {
      theme_notices(&health)
   } else {
      Vec::new()
   };
   let mut switch = vec![switch_row(
      Some(ICON_THEMES),
      "Ativado",
      None,
      active,
      Press::ToggleTheme(index),
      Press::ToggleTheme(index),
   )];
   if let Health::Ready {
      slots, dark, light, ..
   } = health
      && active
   {
      let value = if dark == light {
         format!("{dark} of {slots}")
      } else {
         format!("{dark} dark, {light} light of {slots}")
      };
      switch.push(value_row("Cores personalizadas", &value));
   }
   sections.push(section("", switch));
   sections.extend(param_sections(
      index,
      &theme.params,
      &looks::picked(&theme.file),
   ));
   sections.push(section("", vec![danger(button_row(
      "Excluir",
      ICON_DELETE,
      Some(Press::DeleteTheme(index)),
      false,
   ))]));
   let mut info = vec![value_row("Nome", &theme.name)];
   if let Some(author) = &theme.author {
      info.push(value_row("Autor", author));
   }
   info.push(value_row("Arquivo", &theme.file));
   sections.push(section("Informações", info));
   (theme.name, sections)
}

/// Why theming is off, or a restart it waits on.
fn health_notices(health: &Health) -> Vec<Tree> {
   match health {
      Health::Off(off) => {
         let why = off.to_string();
         let mut chars = why.chars();
         let why = chars
            .next()
            .map_or_default(|first| first.to_uppercase().chain(chars).collect::<String>());
         vec![notice_section(
            "Temas indisponíveis",
            &format!("{why}. O Discord mantém suas cores originais."),
            true,
         )]
      },
      Health::Ready {
         needs_restart: true,
         ..
      } => {
         vec![notice_section(
            "Reinicie para concluir",
            "As novas telas já usam as cores escolhidas. Reinicie o Discord para aplicar em todas as telas.",
            false,
         )]
      },
      Health::Ready { .. } => Vec::new(),
   }
}

/// What the theme showing asks for that is not drawn.
fn theme_notices(health: &Health) -> Vec<Tree> {
   let Health::Ready {
      dark, light, base, ..
   } = *health
   else {
      return Vec::new();
   };
   let mut sections = Vec::new();
   if let Some(base) = base {
      let (written, kind) = match base {
         Base::Light => (light, "tema claro"),
         Base::Dark | Base::Midnight | Base::Darker => (dark, "temas escuros"),
      };
      if written == 0 {
         sections.push(notice_section(
            "Cores originais do Discord",
            &format!("O {kind} continua com as cores originais."),
            false,
         ));
      }
   }
   sections
}

/// Theme `theme`'s `@param` settings, laid out like a plugin's: its switches
/// together, then a section for each other one.
fn param_sections(theme: usize, params: &[Param], picked: &Picked) -> Vec<Tree> {
   let mut switches = Vec::new();
   let mut rest = Vec::new();
   for (at, param) in params.iter().enumerate() {
      let title = if param.label.is_empty() {
         &param.name
      } else {
         &param.label
      };
      let value = param.value(picked);
      match &param.kind {
         ParamKind::Switch { .. } => {
            switches.push(switch_row(
               None,
               title,
               None,
               value == JsonValue::Bool(true),
               Press::ThemeParam(theme, at, 0),
               Press::ThemeParam(theme, at, 0),
            ));
         },
         ParamKind::Select { options } => {
            let rows = (0..)
               .zip(options)
               .map(|(option, name)| {
                  select_row(
                     name,
                     value.as_str() == Some(name),
                     Press::ThemeParam(theme, at, option),
                  )
               })
               .collect();
            rest.push(section(title, rows));
         },
         ParamKind::Number { min, max, .. } => {
            let range = match (min, max) {
               (Some(min), Some(max)) => format!("{min} to {max}"),
               _ => String::new(),
            };
            let field = text_field(
               Field::ThemeParam(theme, at),
               None,
               &range,
               &value.to_string(),
               InputKind::Number,
            );
            rest.push(section(title, vec![field]));
         },
         ParamKind::Color { .. } => {
            let field = text_field(
               Field::ThemeParam(theme, at),
               None,
               "#rrggbb",
               value.as_str().unwrap_or_default(),
               InputKind::Text,
            );
            rest.push(section(title, vec![field]));
         },
      }
   }
   if !switches.is_empty() {
      rest.insert(0, section("Configurações", switches));
   }
   rest
}

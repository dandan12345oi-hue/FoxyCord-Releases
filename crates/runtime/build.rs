//! Bakes the build's version into `PHOENIX_VERSION`: the commit's UTC date and
//! short hash, `2026.11.22.2049-146126e`, so versions sort by date. Nix builds
//! have no git and pass the same in `SUNBIRD_VERSION`. With neither it is `0`,
//! older than any site build. A prerelease build (`SUNBIRD_PRERELEASE`, the
//! workflow's run number, or the commit time under Nix) appends `-pre.<run>`,
//! so it never matches a stable build or another prerelease run, and the
//! launchers and `update::Channel::of_build` can tell which channel it is.

use std::{fmt::Write as _, fs, path::PathBuf, process::Command};

#[path = "../platform.rs"] mod platform;

fn main() {
   platform::aliases();
   foxy_catalog();
   // Moves on every commit, checkout and reset.
   println!("cargo:rerun-if-changed=../../.git/logs/HEAD");
   println!("cargo:rerun-if-env-changed=SUNBIRD_VERSION");
   println!("cargo:rerun-if-env-changed=SUNBIRD_PRERELEASE");
   let git = || {
      Command::new("git")
         .args([
            "log",
            "-1",
            "--no-show-signature",
            "--format=%cd-%h",
            "--date=format-local:%Y.%m.%d.%H%M",
         ])
         .env("TZ", "UTC0")
         .output()
         .ok()
         .filter(|output| output.status.success())
         .and_then(|output| String::from_utf8(output.stdout).ok())
         .map(|version| version.trim().to_owned())
         .filter(|version| !version.is_empty())
   };
   let version = std::env::var("SUNBIRD_VERSION")
      .ok()
      .filter(|version| !version.is_empty())
      .or_else(git)
      .unwrap_or_else(|| "0".to_owned());
   let version = match std::env::var("SUNBIRD_PRERELEASE") {
      Ok(run) if !run.is_empty() => {
         // The site reads the version back with `[\w.-]+` and the stepping
         // stone loaders keep a 47-byte slot for it.
         assert!(
            run.len() <= 10 && run.bytes().all(|byte| byte.is_ascii_digit()),
            "SUNBIRD_PRERELEASE must be a run number, not {run:?}"
         );
         format!("{version}-pre.{run}")
      },
      _ => version,
   };
   println!("cargo:rustc-env=PHOENIX_VERSION={version}");
}

/// Copies references to an optional snapshot prepared for the Android APK.
fn foxy_catalog() {
   println!("cargo:rerun-if-env-changed=FOXY_CATALOG_DIR");
   let mut index = "None".to_owned();
   let mut assets = String::new();
   if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("android")
      && let Some(directory) = std::env::var_os("FOXY_CATALOG_DIR")
   {
      let directory = fs::canonicalize(directory).expect("catalog directory");
      println!("cargo:rerun-if-changed={}", directory.display());
      let manifest = directory.join("index.json");
      assert!(manifest.is_file(), "missing catalog index.json");
      index = format!("Some(include_str!({manifest:?}))");
      let mut paths = fs::read_dir(&directory)
         .expect("catalog contents")
         .map(|entry| entry.expect("catalog entry").path())
         .collect::<Vec<_>>();
      paths.sort();
      for path in paths {
         let Some(ext @ ("wasm" | "js")) = path.extension().and_then(|ext| ext.to_str()) else {
            continue;
         };
         let name = path.file_stem().and_then(|name| name.to_str()).expect("plugin name");
         assert!(name.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit()
            || matches!(b, b'-' | b'_')), "invalid catalog plugin file");
         let file = format!("{name}.{ext}");
         writeln!(assets, "      {name:?} => Some(({file:?}, include_bytes!({path:?}))),")
            .expect("write catalog match arm");
      }
   }
   let out = PathBuf::from(std::env::var_os("OUT_DIR").expect("OUT_DIR"));
   fs::write(out.join("foxy_catalog.rs"), format!(
      "const OFFLINE_INDEX: Option<&str> = {index};
       fn offline_plugin(name: &str) -> Option<(&'static str, &'static [u8])> {{
          match name {{
{assets}      _ => None,
   }}
}}
"
   )).expect("write catalog source");
}

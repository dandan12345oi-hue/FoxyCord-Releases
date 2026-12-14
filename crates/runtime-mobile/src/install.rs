//! Opens Android's installer on an APK in the app's `files` directory, shared
//! through the `FileProvider` Discord declares at `<package>.file-provider`,
//! a name the patcher's package rename keeps.

use std::{
   ffi::CString,
   path::{
      Path,
      PathBuf,
   },
   ptr,
};

use jni_sys::{
   JNIEnv,
   jclass,
   jint,
   jmethodID,
   jobject,
   jvalue,
};

use crate::{
   bridge,
   jvm::{
      self,
      CLASS,
      Class,
      STRING,
      class,
      jni,
      method,
      signature,
   },
};

const ACTIVITY_THREAD: Class = class!(android::app::ActivityThread);
const APPLICATION: Class = class!(android::app::Application);
const CONTEXT: Class = class!(android::content::Context);
const INTENT: Class = class!(android::content::Intent);
const URI: Class = class!(android::net::Uri);
const FILE: Class = class!(java::io::File);
const FILE_PROVIDER: Class = class!(androidx::core::content::FileProvider);
const METHOD: Class = class!(java::lang::reflect::Method);

const FLAG_GRANT_READ_URI_PERMISSION: i32 = 0x0000_0001;
const FLAG_ACTIVITY_NEW_TASK: i32 = 0x1000_0000;
const PACKAGE_MANAGER: Class = class!(android::content::pm::PackageManager);
const COMPONENT_NAME: Class = class!(android::content::ComponentName);

/// The app's real `files` directory from `Application.getFilesDir()`, which
/// matches Android's `FileProvider` `<files-path>` root on both internal
/// storage and adopted SD cards (`/mnt/expand/<uuid>/user/<uid>/<pkg>/files`).
pub fn files_dir() -> Option<PathBuf> {
   let env = jvm::env()?;
   // SAFETY: `env` is this thread's, and every local ref is popped below.
   unsafe {
      if jni!(env, PushLocalFrame, 16) != 0 {
         return None;
      }
      let result = application(env).and_then(|app| {
         let app_class = jni!(env, GetObjectClass, app);
         let get_files = method(env, app_class, c"getFilesDir", signature!(() -> FILE))?;
         let dir = checked(
            env,
            jni!(env, CallObjectMethodA, app, get_files, ptr::null()),
            "no files dir",
         )?;
         let file_class = FILE.find(env)?;
         let get_path = method(
            env,
            file_class,
            c"getAbsolutePath",
            signature!(() -> STRING),
         )?;
         let path = checked(
            env,
            jni!(env, CallObjectMethodA, dir, get_path, ptr::null()),
            "no files dir path",
         )?;
         jvm::read_string(env, path)
            .filter(|path| !path.is_empty())
            .map(PathBuf::from)
            .ok_or_else(|| "empty files dir path".to_owned())
      });
      jni!(env, PopLocalFrame, ptr::null_mut());
      result
         .inspect_err(|err| log::warn!("install: getFilesDir failed: {err}"))
         .ok()
   }
}

pub fn open(apk: &Path) -> Result<(), String> {
   let env = jvm::env().ok_or("no JNI env")?;
   let apk = CString::new(apk.to_str().ok_or("the update path is not UTF-8")?)
      .map_err(|err| err.to_string())?;
   // SAFETY: `env` is this thread's, and every reference made here is local
   // to the frame popped below.
   unsafe {
      if jni!(env, PushLocalFrame, 32) != 0 {
         return Err(failure(env, "out of local references"));
      }
      let result = application(env).and_then(|app| {
         let uri = content_uri(env, app, &apk)?;
         start_view(env, app, uri)
      });
      jni!(env, PopLocalFrame, ptr::null_mut());
      result
   }
}

/// Opens `url` in this app itself, so another app that takes the same links
/// never offers to.
pub fn open_in_app(url: &str) -> Result<(), String> {
   let env = jvm::env().ok_or("no JNI env")?;
   let url = CString::new(url).map_err(|err| err.to_string())?;
   // SAFETY: `env` is this thread's, and every reference made here is local
   // to the frame popped below. Each call's exception is checked before its
   // result is used.
   unsafe {
      if jni!(env, PushLocalFrame, 16) != 0 {
         return Err(failure(env, "out of local references"));
      }
      let result = application(env).and_then(|app| {
         let uri_class = URI.find(env)?;
         let parse = jvm::static_method(env, uri_class, c"parse", signature!((STRING) -> URI))?;
         let uri = checked(
            env,
            jni!(
               env,
               CallStaticObjectMethodA,
               uri_class,
               parse,
               [jvalue {
                  l: jni!(env, NewStringUTF, url.as_ptr()),
               }]
               .as_ptr()
            ),
            "could not parse the link",
         )?;
         let app_class = jni!(env, GetObjectClass, app);
         let package_name = method(env, app_class, c"getPackageName", signature!(() -> STRING))?;
         let package = checked(
            env,
            jni!(env, CallObjectMethodA, app, package_name, ptr::null()),
            "no package name",
         )?;
         let intent_class = INTENT.find(env)?;
         let intent_init = method(
            env,
            intent_class,
            c"<init>",
            signature!((STRING, URI) -> void),
         )?;
         let intent = checked(
            env,
            jni!(
               env,
               NewObjectA,
               intent_class,
               intent_init,
               [
                  jvalue {
                     l: jni!(env, NewStringUTF, c"android.intent.action.VIEW".as_ptr()),
                  },
                  jvalue { l: uri },
               ]
               .as_ptr()
            ),
            "could not make an Intent",
         )?;
         let set_package = method(
            env,
            intent_class,
            c"setPackage",
            signature!((STRING) -> INTENT),
         )?;
         jni!(
            env,
            CallObjectMethodA,
            intent,
            set_package,
            [jvalue { l: package }].as_ptr()
         );
         let add_flags = method(env, intent_class, c"addFlags", signature!((int) -> INTENT))?;
         jni!(
            env,
            CallObjectMethodA,
            intent,
            add_flags,
            [jvalue {
               i: FLAG_ACTIVITY_NEW_TASK,
            }]
            .as_ptr()
         );
         let start = method(
            env,
            app_class,
            c"startActivity",
            signature!((INTENT) -> void),
         )?;
         jni!(
            env,
            CallVoidMethodA,
            app,
            start,
            [jvalue { l: intent }].as_ptr()
         );
         if jni!(env, ExceptionCheck) {
            return Err(failure(env, "the link did not open"));
         }
         Ok(())
      });
      jni!(env, PopLocalFrame, ptr::null_mut());
      result
   }
}

/// Starts Discord's launcher activity in a fresh task and ends this process,
/// so Discord comes back as if relaunched. Returns only when that fails.
pub fn restart() -> Result<(), String> {
   let env = jvm::env().ok_or("no JNI env")?;
   // SAFETY: `env` is this thread's, and every reference made here is local
   // to the frame popped below. Each call's exception is checked before its
   // result is used.
   unsafe {
      if jni!(env, PushLocalFrame, 16) != 0 {
         return Err(failure(env, "out of local references"));
      }
      let result = application(env).and_then(|app| {
         let app_class = jni!(env, GetObjectClass, app);
         let package_name = method(env, app_class, c"getPackageName", signature!(() -> STRING))?;
         let package = checked(
            env,
            jni!(env, CallObjectMethodA, app, package_name, ptr::null()),
            "no package name",
         )?;
         let get_manager = method(
            env,
            app_class,
            c"getPackageManager",
            signature!(() -> PACKAGE_MANAGER),
         )?;
         let manager = checked(
            env,
            jni!(env, CallObjectMethodA, app, get_manager, ptr::null()),
            "no package manager",
         )?;
         let launch_intent = method(
            env,
            PACKAGE_MANAGER.find(env)?,
            c"getLaunchIntentForPackage",
            signature!((STRING) -> INTENT),
         )?;
         let launch = checked(
            env,
            jni!(
               env,
               CallObjectMethodA,
               manager,
               launch_intent,
               [jvalue { l: package }].as_ptr()
            ),
            "Discord has no launcher activity",
         )?;
         let intent_class = INTENT.find(env)?;
         let get_component = method(
            env,
            intent_class,
            c"getComponent",
            signature!(() -> COMPONENT_NAME),
         )?;
         let component = checked(
            env,
            jni!(env, CallObjectMethodA, launch, get_component, ptr::null()),
            "the launcher activity has no component",
         )?;
         // A new task that clears the old one, as Android's own relaunch does.
         let make_restart = jvm::static_method(
            env,
            intent_class,
            c"makeRestartActivityTask",
            signature!((COMPONENT_NAME) -> INTENT),
         )?;
         let intent = checked(
            env,
            jni!(
               env,
               CallStaticObjectMethodA,
               intent_class,
               make_restart,
               [jvalue { l: component }].as_ptr()
            ),
            "could not make the restart Intent",
         )?;
         let start = method(
            env,
            app_class,
            c"startActivity",
            signature!((INTENT) -> void),
         )?;
         jni!(
            env,
            CallVoidMethodA,
            app,
            start,
            [jvalue { l: intent }].as_ptr()
         );
         if jni!(env, ExceptionCheck) {
            return Err(failure(env, "Discord did not restart"));
         }
         Ok(())
      });
      jni!(env, PopLocalFrame, ptr::null_mut());
      result?;
   }
   // The activity manager already holds the start request and launches a new
   // process once this one is gone. SIGKILL skips Discord's own teardown, which
   // could hang or report a crash.
   // SAFETY: signals this process only.
   unsafe { libc::kill(libc::getpid(), libc::SIGKILL) };
   Ok(())
}

/// The app's `Application`.
///
/// # Safety
///
/// `env` is the current thread's `JNIEnv`, inside a local frame.
pub unsafe fn application(env: *mut JNIEnv) -> Result<jobject, String> {
   // SAFETY: forwarded from `open`.
   unsafe {
      let thread = ACTIVITY_THREAD.find(env)?;
      let current = jvm::static_method(
         env,
         thread,
         c"currentApplication",
         signature!(() -> APPLICATION),
      )?;
      checked(
         env,
         jni!(env, CallStaticObjectMethodA, thread, current, ptr::null()),
         "no Application",
      )
   }
}

/// A `content://` URI for `apk` that the installer may read.
///
/// # Safety
///
/// As [`application`], with `app` the `Application`.
unsafe fn content_uri(env: *mut JNIEnv, app: jobject, apk: &CString) -> Result<jobject, String> {
   // SAFETY: forwarded from `open`. Each call's exception is checked before
   // its result is used.
   unsafe {
      let app_class = jni!(env, GetObjectClass, app);
      let package_name = method(env, app_class, c"getPackageName", signature!(() -> STRING))?;
      let package = checked(
         env,
         jni!(env, CallObjectMethodA, app, package_name, ptr::null()),
         "no package name",
      )?;
      let package = jvm::read_string(env, package).ok_or("no package name")?;
      let authority =
         CString::new(format!("{package}.file-provider")).map_err(|err| err.to_string())?;

      let file_class = FILE.find(env)?;
      let file_init = method(env, file_class, c"<init>", signature!((STRING) -> void))?;
      let file = checked(
         env,
         jni!(
            env,
            NewObjectA,
            file_class,
            file_init,
            [jvalue {
               l: jni!(env, NewStringUTF, apk.as_ptr()),
            }]
            .as_ptr()
         ),
         "could not make a File",
      )?;

      let provider = bridge::jni::app_class(env, FILE_PROVIDER)
         .ok_or("Discord has no androidx FileProvider")?;
      let uri_for_file = method_by_types(env, provider, &[CONTEXT, STRING, FILE], URI)?;
      checked(
         env,
         jni!(
            env,
            CallStaticObjectMethodA,
            provider,
            uri_for_file,
            [
               jvalue { l: app },
               jvalue {
                  l: jni!(env, NewStringUTF, authority.as_ptr()),
               },
               jvalue { l: file },
            ]
            .as_ptr()
         ),
         "the FileProvider does not share the update",
      )
   }
}

/// The static method of `class` that takes `params` and returns `returns`.
/// Discord's build renames `FileProvider.getUriForFile`, so it is found by
/// its types.
///
/// # Safety
///
/// As [`content_uri`], with `class` a live class reference.
unsafe fn method_by_types(
   env: *mut JNIEnv,
   class: jclass,
   params: &[Class],
   returns: Class,
) -> Result<jmethodID, String> {
   const STATIC: jint = 0x0008;

   // SAFETY: forwarded from `open`. Every reflective call is on a `Method` the
   // class just listed, with no arguments or one it accepts.
   unsafe {
      let declared = method(
         env,
         CLASS.find(env)?,
         c"getDeclaredMethods",
         signature!(() -> [METHOD]),
      )?;
      let methods = checked(
         env,
         jni!(env, CallObjectMethodA, class, declared, ptr::null()),
         "could not list the FileProvider's methods",
      )?;
      let method_class = METHOD.find(env)?;
      let modifiers = method(env, method_class, c"getModifiers", signature!(() -> int))?;
      let return_type = method(env, method_class, c"getReturnType", signature!(() -> CLASS))?;
      let param_types = method(
         env,
         method_class,
         c"getParameterTypes",
         signature!(() -> [CLASS]),
      )?;
      let wanted = params
         .iter()
         .map(|param| param.find(env))
         .collect::<Result<Vec<_>, _>>()?;
      let returns = returns.find(env)?;

      for index in 0..jni!(env, GetArrayLength, methods) {
         let candidate = jni!(env, GetObjectArrayElement, methods, index);
         let is_static = jni!(env, CallIntMethodA, candidate, modifiers, ptr::null()) & STATIC != 0;
         let returned = jni!(env, CallObjectMethodA, candidate, return_type, ptr::null());
         let types = jni!(env, CallObjectMethodA, candidate, param_types, ptr::null());
         if jni!(env, ExceptionCheck) {
            return Err(failure(env, "could not read a FileProvider method"));
         }
         let matches = is_static
            && jni!(env, IsSameObject, returned, returns)
            && usize::try_from(jni!(env, GetArrayLength, types)) == Ok(wanted.len())
            && wanted.iter().zip(0..).all(|(&param, at)| {
               jni!(
                  env,
                  IsSameObject,
                  jni!(env, GetObjectArrayElement, types, at),
                  param
               )
            });
         if matches {
            return Ok(jni!(env, FromReflectedMethod, candidate));
         }
         for local in [candidate, returned, types] {
            jni!(env, DeleteLocalRef, local);
         }
      }
      Err("Discord's FileProvider has no getUriForFile".to_owned())
   }
}

/// Starts the installer's activity on `uri`.
///
/// # Safety
///
/// As [`content_uri`], with `uri` a `content://` URI.
unsafe fn start_view(env: *mut JNIEnv, app: jobject, uri: jobject) -> Result<(), String> {
   // SAFETY: forwarded from `open`.
   unsafe {
      let intent_class = INTENT.find(env)?;
      let intent_init = method(env, intent_class, c"<init>", signature!((STRING) -> void))?;
      let intent = checked(
         env,
         jni!(
            env,
            NewObjectA,
            intent_class,
            intent_init,
            [jvalue {
               l: jni!(env, NewStringUTF, c"android.intent.action.VIEW".as_ptr()),
            }]
            .as_ptr()
         ),
         "could not make an Intent",
      )?;
      let set_data = method(
         env,
         intent_class,
         c"setDataAndType",
         signature!((URI, STRING) -> INTENT),
      )?;
      let kind = jni!(
         env,
         NewStringUTF,
         c"application/vnd.android.package-archive".as_ptr()
      );
      jni!(
         env,
         CallObjectMethodA,
         intent,
         set_data,
         [jvalue { l: uri }, jvalue { l: kind }].as_ptr()
      );
      let add_flags = method(env, intent_class, c"addFlags", signature!((int) -> INTENT))?;
      jni!(
         env,
         CallObjectMethodA,
         intent,
         add_flags,
         [jvalue {
            i: FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK,
         }]
         .as_ptr()
      );
      let start = method(
         env,
         jni!(env, GetObjectClass, app),
         c"startActivity",
         signature!((INTENT) -> void),
      )?;
      jni!(
         env,
         CallVoidMethodA,
         app,
         start,
         [jvalue { l: intent }].as_ptr()
      );
      if jni!(env, ExceptionCheck) {
         return Err(failure(env, "the installer did not open"));
      }
      Ok(())
   }
}

/// `object` unless the call that made it threw or returned null.
///
/// # Safety
///
/// `env` is the current thread's `JNIEnv`.
unsafe fn checked(env: *mut JNIEnv, object: jobject, what: &str) -> Result<jobject, String> {
   // SAFETY: forwarded from the caller.
   unsafe {
      if jni!(env, ExceptionCheck) || object.is_null() {
         return Err(failure(env, what));
      }
   }
   Ok(object)
}

/// The pending exception's text, or `what` when there is none.
unsafe fn failure(env: *mut JNIEnv, what: &str) -> String {
   // SAFETY: forwarded from the caller.
   unsafe { jvm::take_exception(env) }
      .map_or_else(|| what.to_owned(), |thrown| format!("{what}: {thrown}"))
}

/// Store a generated WAV in the application's private files directory and
/// expose only that file, through the existing provider, on explicit Share.
pub fn share_foxy_wav(bytes: &[u8]) -> Result<(), String> {
   if bytes.len() < 44 || bytes.len() > 12 * 1024 * 1024 || &bytes[..4] != b"RIFF" || &bytes[8..12] != b"WAVE" {
      return Err("WAV inválido".to_owned());
   }
   share_foxy_file(bytes, "foxy-voice", "wav", c"audio/wav")
}

/// Opens the activity editor's date and time picker and returns its local time
/// as Unix milliseconds. The result stays in app-private storage for this call.
pub fn pick_foxy_activity_date(initial: i64) -> Result<Option<Vec<u8>>, String> {
   use std::{
      io::ErrorKind,
      sync::atomic::{AtomicU64, Ordering},
      time::{Duration, Instant, SystemTime, UNIX_EPOCH},
   };
   static NEXT: AtomicU64 = AtomicU64::new(0);
   let dir = files_dir().ok_or("Diretório do aplicativo indisponível")?.join("foxy-activity-date");
   std::fs::create_dir_all(&dir).map_err(|err| err.to_string())?;
   if let Ok(files) = std::fs::read_dir(&dir) {
      for entry in files.flatten() {
         if entry.metadata().ok().and_then(|metadata| metadata.modified().ok())
            .and_then(|time| time.elapsed().ok()).is_some_and(|age| age.as_secs() > 86400) {
            let _ = std::fs::remove_file(entry.path());
         }
      }
   }
   let now = SystemTime::now().duration_since(UNIX_EPOCH).map_err(|err| err.to_string())?;
   let token = format!("{}-{}", now.as_millis(), NEXT.fetch_add(1, Ordering::Relaxed));
   let path = dir.join(format!("{token}.result"));
   open_foxy_date_picker(&token, initial)?;
   let deadline = Instant::now() + Duration::from_secs(180);
   loop {
      match std::fs::read(&path) {
         Ok(answer) => {
            let _ = std::fs::remove_file(&path);
            if answer == b"cancel" { return Ok(None); }
            if (1..=15).contains(&answer.len()) && answer.iter().all(u8::is_ascii_digit) {
               return Ok(Some(answer));
            }
            return Err("Data retornada inválida".to_owned());
         }
         Err(err) if err.kind() == ErrorKind::NotFound => {}
         Err(err) => return Err(err.to_string()),
      }
      if Instant::now() >= deadline { return Ok(None); }
      std::thread::sleep(Duration::from_millis(150));
   }
}

fn open_foxy_date_picker(token: &str, initial: i64) -> Result<(), String> {
   let env = jvm::env().ok_or("no JNI env")?;
   let token = CString::new(token).map_err(|err| err.to_string())?;
   let initial = CString::new(initial.to_string()).map_err(|err| err.to_string())?;
   // SAFETY: all Android references are thread-local and released with this frame.
   unsafe {
      if jni!(env, PushLocalFrame, 24) != 0 { return Err(failure(env, "no local frame")); }
      let launched = application(env).and_then(|app| {
         let app_class = jni!(env, GetObjectClass, app);
         let get_package = method(env, app_class, c"getPackageName", signature!(() -> STRING))?;
         let package = checked(env, jni!(env, CallObjectMethodA, app, get_package, ptr::null()), "no package")?;
         let cls = INTENT.find(env)?;
         let init = method(env, cls, c"<init>", signature!(() -> void))?;
         let intent = checked(env, jni!(env, NewObjectA, cls, init, ptr::null()), "no intent")?;
         let component = checked(env, jni!(env, NewStringUTF, c"foxy.date.DatePickerActivity".as_ptr()), "no component")?;
         let set_class = method(env, cls, c"setClassName", signature!((STRING, STRING) -> INTENT))?;
         checked(env, jni!(env, CallObjectMethodA, intent, set_class, [jvalue { l: package }, jvalue { l: component }].as_ptr()), "no picker class")?;
         let put = method(env, cls, c"putExtra", signature!((STRING, STRING) -> INTENT))?;
         for (key, value) in [(c"request", token.as_c_str()), (c"initial", initial.as_c_str())] {
            let key = checked(env, jni!(env, NewStringUTF, key.as_ptr()), "no extra key")?;
            let value = checked(env, jni!(env, NewStringUTF, value.as_ptr()), "no extra value")?;
            checked(env, jni!(env, CallObjectMethodA, intent, put, [jvalue { l: key }, jvalue { l: value }].as_ptr()), "cannot put extra")?;
         }
         let flags = method(env, cls, c"addFlags", signature!((int) -> INTENT))?;
         checked(env, jni!(env, CallObjectMethodA, intent, flags, [jvalue { i: FLAG_ACTIVITY_NEW_TASK }].as_ptr()), "cannot set flags")?;
         let start = method(env, app_class, c"startActivity", signature!((INTENT) -> void))?;
         jni!(env, CallVoidMethodA, app, start, [jvalue { l: intent }].as_ptr());
         if jni!(env, ExceptionCheck) { return Err(failure(env, "Não foi possível abrir o calendário")); }
         Ok(())
      });
      jni!(env, PopLocalFrame, ptr::null_mut());
      launched
   }
}

pub fn share_foxy_activity(json: &str) -> Result<(), String> {
   if json.len() > 32 * 1024 || !serde_json::from_str::<serde_json::Value>(json).is_ok_and(|value| value.is_object()) {
      return Err("Configuração inválida".to_owned());
   }
   share_foxy_file(json.as_bytes(), "foxy-activity", "json", c"application/json")
}

fn share_foxy_file(bytes: &[u8], folder: &str, extension: &str, media_type: &std::ffi::CStr) -> Result<(), String> {
   use std::io::Write;
   use std::sync::atomic::{AtomicU64, Ordering};
   static SEQ: AtomicU64 = AtomicU64::new(0);
   let dir = files_dir().ok_or("Diretório do aplicativo indisponível")?.join(folder);
   std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
   // Only remove old generated files, never user attachments or unrelated app data.
   if let Ok(entries) = std::fs::read_dir(&dir) {
      for entry in entries.flatten() {
         let name = entry.file_name();
         if name.to_string_lossy().starts_with("foxy-") && entry.path().extension().is_some_and(|x| x == extension)
            && entry.metadata().ok().and_then(|m| m.modified().ok()).and_then(|t| t.elapsed().ok()).is_some_and(|age| age.as_secs() > 86400) {
            let _ = std::fs::remove_file(entry.path());
         }
      }
   }
   let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e| e.to_string())?.as_millis();
   let path = dir.join(format!("foxy-{stamp}-{}.{extension}", SEQ.fetch_add(1, Ordering::Relaxed)));
   let mut file = std::fs::OpenOptions::new().write(true).create_new(true).open(&path).map_err(|e| e.to_string())?;
   let result = file.write_all(bytes).and_then(|()| file.sync_all());
   drop(file);
   if let Err(e) = result { let _ = std::fs::remove_file(&path); return Err(e.to_string()); }
   let share = (|| {
      let env = jvm::env().ok_or("no JNI env")?;
      let filename = CString::new(path.to_str().ok_or("Caminho inválido")?).map_err(|e| e.to_string())?;
      // SAFETY: all references live in this thread-local JNI frame.
      unsafe {
         if jni!(env, PushLocalFrame, 32) != 0 { return Err(failure(env, "no local frame")); }
         let result = application(env).and_then(|app| {
            let uri = content_uri(env, app, &filename)?;
            start_file_share(env, app, uri, media_type)
         });
         jni!(env, PopLocalFrame, ptr::null_mut());
         result
      }
   })();
   if share.is_err() { let _ = std::fs::remove_file(&path); }
   share
}

unsafe fn start_file_share(env: *mut JNIEnv, app: jobject, uri: jobject, media_type: &std::ffi::CStr) -> Result<(), String> {
   const PARCELABLE: Class = class!(android::os::Parcelable);
   const CHAR_SEQUENCE: Class = class!(java::lang::CharSequence);
   unsafe {
      let cls = INTENT.find(env)?;
      let init = method(env, cls, c"<init>", signature!((STRING) -> void))?;
      let action = checked(env, jni!(env, NewStringUTF, c"android.intent.action.SEND".as_ptr()), "no action")?;
      let intent = checked(env, jni!(env, NewObjectA, cls, init, [jvalue { l: action }].as_ptr()), "no intent")?;
      let set_type = method(env, cls, c"setType", signature!((STRING) -> INTENT))?;
      let mime = checked(env, jni!(env, NewStringUTF, media_type.as_ptr()), "no MIME")?;
      checked(env, jni!(env, CallObjectMethodA, intent, set_type, [jvalue { l: mime }].as_ptr()), "cannot set MIME")?;
      let extra = method(env, cls, c"putExtra", signature!((STRING, PARCELABLE) -> INTENT))?;
      let key = checked(env, jni!(env, NewStringUTF, c"android.intent.extra.STREAM".as_ptr()), "no extra")?;
      checked(env, jni!(env, CallObjectMethodA, intent, extra, [jvalue { l: key }, jvalue { l: uri }].as_ptr()), "cannot attach file")?;
      let flags = method(env, cls, c"addFlags", signature!((int) -> INTENT))?;
      checked(env, jni!(env, CallObjectMethodA, intent, flags, [jvalue { i: FLAG_GRANT_READ_URI_PERMISSION }].as_ptr()), "cannot grant read")?;
      let chooser_fn = jvm::static_method(env, cls, c"createChooser", signature!((INTENT, CHAR_SEQUENCE) -> INTENT))?;
      let title = checked(env, jni!(env, NewStringUTF, c"FoxyCord".as_ptr()), "no title")?;
      let chooser = checked(env, jni!(env, CallStaticObjectMethodA, cls, chooser_fn, [jvalue { l: intent }, jvalue { l: title }].as_ptr()), "no chooser")?;
      checked(env, jni!(env, CallObjectMethodA, chooser, flags, [jvalue { i: FLAG_ACTIVITY_NEW_TASK | FLAG_GRANT_READ_URI_PERMISSION }].as_ptr()), "cannot open chooser")?;
      let start = method(env, jni!(env, GetObjectClass, app), c"startActivity", signature!((INTENT) -> void))?;
      jni!(env, CallVoidMethodA, app, start, [jvalue { l: chooser }].as_ptr());
      if jni!(env, ExceptionCheck) { return Err(failure(env, "Não foi possível compartilhar")); }
      Ok(())
   }
}

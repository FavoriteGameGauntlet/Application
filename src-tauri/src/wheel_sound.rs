use serde::Deserialize;
use std::{borrow::Cow, fs, io::ErrorKind, path::PathBuf};
use tauri::{
    ipc::{InvokeBody, Request, Response},
    AppHandle, Manager,
};

fn sound_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("wheel-sound"))
}

#[tauri::command]
pub fn wheel_sound_read(app: AppHandle) -> Result<Response, String> {
    match fs::read(sound_path(&app)?) {
        Ok(bytes) => Ok(Response::new(bytes)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(Response::new(Vec::<u8>::new())),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub fn wheel_sound_save(app: AppHandle, request: Request<'_>) -> Result<(), String> {
    // Tauri serializes binary uploads as JSON arrays on its postMessage transport.
    let bytes = match request.body() {
        InvokeBody::Raw(bytes) => Cow::Borrowed(bytes.as_slice()),
        InvokeBody::Json(value) => {
            Cow::Owned(Vec::<u8>::deserialize(value).map_err(|e| e.to_string())?)
        }
    };
    let path = sound_path(&app)?;
    let pending = path.with_extension("tmp");
    // Keep the previous selection if writing the replacement fails.
    fs::write(&pending, bytes)
        .and_then(|()| fs::rename(&pending, path))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn wheel_sound_clear(app: AppHandle) -> Result<(), String> {
    match fs::remove_file(sound_path(&app)?) {
        Err(e) if e.kind() != ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}

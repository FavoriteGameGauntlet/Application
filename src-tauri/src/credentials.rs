use crate::http::Http;
use keyring::Entry;
use serde::{Deserialize, Serialize};
use std::{fs, io, path::PathBuf};
use tauri::{async_runtime::spawn_blocking, AppHandle, Manager, State};
use tauri_plugin_stronghold::stronghold::Stronghold;

const SNAPSHOT: &str = "credentials.hold";
const CLIENT: &[u8] = b"auth";
const RECORD: &[u8] = b"credentials";

#[derive(Serialize, Deserialize)]
struct Credentials {
    login: String,
    password: String,
}

fn credential_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|_| "Credential storage path is unavailable".into())
}

fn key_entry(app: &AppHandle) -> Result<Entry, String> {
    Entry::new(&app.config().identifier, "stronghold-key")
        .map_err(|_| "System credential storage is unavailable".into())
}

fn read_credentials(app: &AppHandle) -> Result<Option<Credentials>, String> {
    let path = credential_dir(app)?.join(SNAPSHOT);
    if !path
        .try_exists()
        .map_err(|_| "Could not check the credential snapshot")?
    {
        return Ok(None);
    }
    let key = key_entry(app)?
        .get_secret()
        .map_err(|_| "Could not read the Stronghold key")?;
    let stronghold = Stronghold::new(&path, key).map_err(|_| "Could not open Stronghold")?;
    let client = stronghold
        .load_client(CLIENT)
        .map_err(|_| "Could not load the Stronghold client")?;
    let record = client
        .store()
        .get(RECORD)
        .map_err(|_| "Could not read saved credentials")?;
    record
        .map(|bytes| serde_json::from_slice(&bytes).map_err(|_| "Invalid saved credentials".into()))
        .transpose()
}

#[tauri::command]
pub async fn save_credentials(
    app: AppHandle,
    login: String,
    password: String,
) -> Result<(), String> {
    spawn_blocking(move || {
        let dir = credential_dir(&app)?;
        fs::create_dir_all(&dir).map_err(|_| "Could not create the credential directory")?;

        let entry = key_entry(&app)?;
        let key = match entry.get_secret() {
            Ok(key) => key,
            Err(keyring::Error::NoEntry) => {
                let mut key = vec![0; 32];
                getrandom::fill(&mut key).map_err(|_| "Could not generate the Stronghold key")?;
                entry
                    .set_secret(&key)
                    .map_err(|_| "Could not save the Stronghold key")?;
                key
            }
            Err(_) => return Err("Could not read the Stronghold key".into()),
        };

        let temporary =
            tempfile::tempdir_in(&dir).map_err(|_| "Could not stage the credential snapshot")?;
        let staged_path = temporary.path().join(SNAPSHOT);
        let stronghold =
            Stronghold::new(&staged_path, key).map_err(|_| "Could not open Stronghold")?;
        let client = stronghold
            .create_client(CLIENT)
            .map_err(|_| "Could not create the Stronghold client")?;
        let record = serde_json::to_vec(&Credentials { login, password })
            .map_err(|_| "Could not encode credentials")?;
        client
            .store()
            .insert(RECORD.to_vec(), record, None)
            .map_err(|_| "Could not store credentials")?;
        stronghold.save().map_err(|_| "Could not save Stronghold")?;
        fs::rename(staged_path, dir.join(SNAPSHOT))
            .map_err(|_| "Could not replace the credential snapshot".into())
    })
    .await
    .map_err(|_| "Credential storage task failed")?
}

#[tauri::command]
pub async fn forget_credentials(app: AppHandle) -> Result<(), String> {
    match fs::remove_file(credential_dir(&app)?.join(SNAPSHOT)) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(_) => Err("Could not remove the credential snapshot".into()),
    }
}

#[tauri::command]
pub async fn restore_session(
    app: AppHandle,
    http: State<'_, Http>,
    login: String,
) -> Result<bool, String> {
    let saved = spawn_blocking(move || read_credentials(&app))
        .await
        .map_err(|_| "Credential storage task failed")??;
    let Some(credentials) = saved.filter(|credentials| credentials.login == login) else {
        return Ok(false);
    };

    let body = serde_json::to_string(&credentials).map_err(|_| "Could not encode credentials")?;
    http.sign_in_saved(body).await
}

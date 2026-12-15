use crate::http::Http;
use crate::session_recovery_trace::RecoveryTrace;
use hex::FromHex;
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
    Entry::new(&app.config().identifier, "stronghold-key-hex")
        .map_err(|_| "System credential storage is unavailable".into())
}

fn read_key(entry: &Entry) -> Result<Option<[u8; 32]>, String> {
    match entry.get_password() {
        Ok(text) => <[u8; 32]>::from_hex(text)
            .map(Some)
            .map_err(|_| "Invalid Stronghold key".into()),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(_) => Err("Could not read the Stronghold key".into()),
    }
}

fn get_or_create_key(entry: &Entry) -> Result<[u8; 32], String> {
    if let Some(key) = read_key(entry)? {
        return Ok(key);
    }
    let mut key = [0; 32];
    getrandom::fill(&mut key).map_err(|_| "Could not generate the Stronghold key")?;
    entry
        .set_password(&hex::encode(key))
        .map_err(|_| "Could not save the Stronghold key")?;
    Ok(key)
}

fn read_credentials(app: &AppHandle, trace: RecoveryTrace) -> Result<Option<Credentials>, String> {
    trace.mark("storage worker started");
    let path = credential_dir(app)?.join(SNAPSHOT);
    if !path
        .try_exists()
        .map_err(|_| "Could not check the credential snapshot")?
    {
        return Ok(None);
    }
    trace.mark("system key read started");
    let key = key_entry(app).and_then(|entry| read_key(&entry));
    trace.mark("system key read finished");
    let Some(key) = key? else {
        return Ok(None);
    };
    trace.mark("Stronghold snapshot open started");
    let stronghold = Stronghold::new(&path, key.into()).map_err(|_| "Could not open Stronghold");
    trace.mark("Stronghold snapshot open finished");
    let stronghold = stronghold?;
    let client = stronghold
        .load_client(CLIENT)
        .map_err(|_| "Could not load the Stronghold client")?;
    let record = client
        .store()
        .get(RECORD)
        .map_err(|_| "Could not read saved credentials")?;
    let credentials = record
        .map(|bytes| serde_json::from_slice(&bytes).map_err(|_| "Invalid saved credentials".into()))
        .transpose();
    trace.mark("saved credential record read finished");
    credentials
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

        let key = get_or_create_key(&key_entry(&app)?)?;

        let temporary =
            tempfile::tempdir_in(&dir).map_err(|_| "Could not stage the credential snapshot")?;
        let staged_path = temporary.path().join(SNAPSHOT);
        let stronghold =
            Stronghold::new(&staged_path, key.into()).map_err(|_| "Could not open Stronghold")?;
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
    let trace = RecoveryTrace::new();
    trace.mark("session recovery started");
    let saved = spawn_blocking(move || read_credentials(&app, trace)).await;
    trace.mark("storage worker finished");
    let saved = saved.map_err(|_| "Credential storage task failed")??;
    let Some(credentials) = saved.filter(|credentials| credentials.login == login) else {
        return Ok(false);
    };

    let body = serde_json::to_string(&credentials).map_err(|_| "Could not encode credentials")?;
    let result = http.sign_in_saved(body, trace).await;
    trace.mark("session recovery finished");
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use keyring::mock::MockCredential;

    #[test]
    fn saves_and_reuses_a_hex_key() {
        let entry = Entry::new_with_credential(Box::new(MockCredential::default()));
        assert_eq!(read_key(&entry).unwrap(), None);
        let key = get_or_create_key(&entry).unwrap();
        assert_eq!(entry.get_password().unwrap(), hex::encode(key));
        assert_eq!(read_key(&entry).unwrap(), Some(key));
        assert_eq!(get_or_create_key(&entry).unwrap(), key);
    }

    #[test]
    fn does_not_overwrite_an_invalid_key() {
        let entry = Entry::new_with_credential(Box::new(MockCredential::default()));
        for text in ["00".repeat(31), "gg".repeat(32)] {
            entry.set_password(&text).unwrap();
            assert!(get_or_create_key(&entry).is_err());
            assert_eq!(entry.get_password().unwrap(), text);
        }
    }
}

#[tauri::command]
fn save_gpx(default_name: String, content: String) -> Result<Option<String>, String> {
    let selected = rfd::FileDialog::new()
        .add_filter("GPX route", &["gpx"])
        .set_file_name(&default_name)
        .save_file();

    match selected {
        Some(path) => {
            let path = if path.extension().is_none() {
                path.with_extension("gpx")
            } else {
                path
            };
            std::fs::write(&path, content).map_err(|err| err.to_string())?;
            Ok(Some(path.to_string_lossy().into_owned()))
        }
        None => Ok(None),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_gpx])
        .run(tauri::generate_context!())
        .expect("error while running TrailWeave");
}

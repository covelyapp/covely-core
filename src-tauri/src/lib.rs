

#[tauri::command]
fn greet(name: &str) -> String {
    core_rust::greet(name)
}

#[tauri::command]
async fn get_machine_id() -> Result<String, String> {
    pro_rust::get_machine_id().await
}

#[tauri::command]
async fn verify_license(
    payload_b64: String, 
    signature_b64: String, 
    public_key_b64: String
) -> Result<pro_rust::LicenseVerificationResult, String> {
    pro_rust::verify_license(payload_b64, signature_b64, public_key_b64).await
}

#[tauri::command]
async fn bk_encrypt_db(source_path: String, dest_path: String) -> Result<(), String> {
    pro_rust::bk_encrypt_db(source_path, dest_path).await
}

#[tauri::command]
async fn bk_decrypt_db(source_path: String, dest_path: String) -> Result<(), String> {
    pro_rust::bk_decrypt_db(source_path, dest_path).await
}

#[tauri::command]
fn check_biometry_status() -> bool {
    core_rust::check_biometry_status()
}

#[tauri::command]
async fn authenticate_biometry(reason: String) -> bool {
    core_rust::authenticate_biometry(reason).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = core_rust::get_migrations();

    #[cfg(target_os = "linux")]
    {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
        std::env::set_var("LIBGL_ALWAYS_SOFTWARE", "1");
        std::env::set_var("GSK_RENDERER", "cairo");
        std::env::set_var("GDK_BACKEND", "x11");
        std::env::set_var("__NV_DISABLE_EXPLICIT_SYNC", "1");
        std::env::set_var("WEBKIT_DISABLE_COMPOSITING_MODE", "1");
        std::env::set_var("NO_AT_BRIDGE", "1");
        std::env::set_var("WEBKIT_SKIA_ENABLE_CPU_RENDERING", "1");
        std::env::set_var("WEBKIT_WEBGL_DISABLE_GBM", "1");
        std::env::set_var("GALLIUM_DRIVER", "llvmpipe");
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_iap::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:finance.db", migrations)
                .build(),
        )
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            greet, 
            check_biometry_status, 
            authenticate_biometry,
            get_machine_id,
            verify_license,
            bk_encrypt_db,
            bk_decrypt_db
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

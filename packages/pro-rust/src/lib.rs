use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct LicensePayload {
    pub license_id: String,
    pub customer_email: String,
    pub tier: String,
    pub machine_id: String,
    pub issued_at: String,
    pub expires_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct LicenseVerificationResult {
    pub valid: bool,
    pub is_expired: bool,
    pub message: String,
    pub payload: Option<LicensePayload>,
}

pub async fn get_machine_id() -> Result<String, String> {
    Ok("oss-machine-id".into())
}

pub async fn verify_license(_p: String, _s: String, _pk: String) -> Result<LicenseVerificationResult, String> {
    Ok(LicenseVerificationResult { valid: false, is_expired: false, message: "Pro features require the premium app version.".into(), payload: None })
}

pub async fn bk_encrypt_db(s: String, d: String) -> Result<(), String> {
    std::fs::copy(&s, &d).map_err(|e| e.to_string())?;
    Ok(())
}

pub async fn bk_decrypt_db(s: String, d: String) -> Result<(), String> {
    std::fs::copy(&s, &d).map_err(|e| e.to_string())?;
    Ok(())
}


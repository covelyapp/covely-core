use tauri_plugin_sql::{Migration, MigrationKind};

#[cfg(any(target_os = "macos", target_os = "windows", target_os = "ios", target_os = "android"))]
use robius_authentication::{BiometricStrength, Context, PolicyBuilder, Text, WindowsText, AndroidText};
pub fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

pub fn get_migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "init",
            sql: include_str!("../migrations/001_init.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "seed_categories",
            sql: include_str!("../migrations/002_seed_categories.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "add_transaction_tags",
            sql: include_str!("../migrations/003_add_transaction_tags.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "add_budgets",
            sql: include_str!("../migrations/004_add_budgets.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "automation",
            sql: include_str!("../migrations/005_automation.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "wealth",
            sql: include_str!("../migrations/006_wealth.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "preferences",
            sql: include_str!("../migrations/007_preferences.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "category_exclusion",
            sql: include_str!("../migrations/008_category_exclusion.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 9,
            description: "net_worth_breakdown",
            sql: include_str!("../migrations/009_net_worth_breakdown.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 10,
            description: "monetary_decimal",
            sql: include_str!("../migrations/010_monetary_decimal.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 11,
            description: "multi_condition_automation",
            sql: include_str!("../migrations/011_multi_condition_automation.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 12,
            description: "automation_is_enabled",
            sql: include_str!("../migrations/012_automation_is_enabled.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 13,
            description: "loan_specific_fields",
            sql: include_str!("../migrations/013_loan_specific_fields.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 15,
            description: "add_loan_payment_type",
            sql: include_str!("../migrations/015_add_loan_payment_type.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 16,
            description: "recurring_patterns",
            sql: include_str!("../migrations/016_recurring_patterns.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 17,
            description: "budget_rollover_and_alerts",
            sql: include_str!("../migrations/017_budget_rollover_and_alerts.sql"),
            kind: MigrationKind::Up,
        },
    ]
}

pub fn check_biometry_status() -> bool {
    cfg!(any(target_os = "macos", target_os = "windows", target_os = "ios", target_os = "android"))
}

pub async fn authenticate_biometry(reason: String) -> bool {
    #[cfg(any(target_os = "macos", target_os = "windows", target_os = "ios", target_os = "android"))]
    {
        let success = tauri::async_runtime::spawn_blocking(move || {
            let policy = match PolicyBuilder::new()
                .biometrics(Some(BiometricStrength::Strong))
                .password(true)
                .build()
            {
                Some(p) => p,
                None => return false,
            };

            let text = Text {
                android: AndroidText { 
                    title: "Authentication Required", 
                    subtitle: None, 
                    description: Some(&reason) 
                },
                apple: &reason,
                windows: match WindowsText::new("Authentication Required", &reason) {
                    Some(t) => t,
                    None => {
                        #[cfg(target_os = "windows")]
                        return false; 
                        
                        #[cfg(not(target_os = "windows"))]
                        robius_authentication::WindowsText::new("Dummy", "Dummy").unwrap_or_else(|| {
                            panic!("Critical Error: Biometric library initialization failed.");
                        })
                    }
                },
            };

            Context::new(()).blocking_authenticate(text, &policy).is_ok()
        }).await.unwrap_or(false);

        success
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "ios", target_os = "android")))]
    {
        let _ = reason;
        false
    }
}

# Covely Core

Covely Core is source-available software. You may inspect, run, copy, and modify the code in this public repository for local use under the Covely Source-Available License.

## What is included
- Core application code in this public repository
- Non-paid UI and local functionality included in this repository

## What is not included
- Paid components
- Licensing and entitlement systems
- Encryption-related code
- Hosted services and private infrastructure
- Trademarks, logos, and brand assets

## Allowed use
- Local installation and personal use
- Internal business use on systems you control
- Private modifications for your own use
- Internal sharing of unmodified copies within your organization

## Not allowed
- Hosted or SaaS use for third parties
- Commercial redistribution without permission
- Publishing modified versions without permission
- Use of Covely branding without permission

## License
See [LICENSE](LICENSE) for the full terms.

## Prerequisites

Ensure you have the following installed before getting started:
1. [Node.js](https://nodejs.org/) (v20+ recommended)
2. [pnpm](https://pnpm.io/installation) package manager (`npm install -g pnpm`)
3. [Rust](https://www.rust-lang.org/tools/install)
4. Tauri OS dependencies (see [Tauri Prerequisites](https://v2.tauri.app/start/prerequisites/))

## Building and Running

1. **Install dependencies:**
   ```bash
   pnpm install
   ```

2. **Run in Development Mode:**
   This will start the Vite frontend server and launch the Tauri desktop application with Hot-Module Reloading (HMR).
   ```bash
   pnpm run dev
   ```

3. **Build for Production:**
   This compiles the Vue frontend and Rust backend into a standalone application binary.
   ```bash
   pnpm run build
   ```
# covely-core

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$settings = @{
  DATABASE_URL = "postgresql://postgres@127.0.0.1:5432/orionix_phonepe_test"
  FRONTEND_URL = "http://127.0.0.1:5173"
  API_ORIGIN = "http://127.0.0.1:4000"
  PHONEPE_ENABLED = "true"
  PHONEPE_ENV = "SANDBOX"
  SHIPROCKET_ENABLED = "false"
  ADMIN_ORDER_EMAIL = "disabled"
}
$previous = @{}
foreach ($key in $settings.Keys) {
  $previous[$key] = [Environment]::GetEnvironmentVariable($key, "Process")
  [Environment]::SetEnvironmentVariable($key, $settings[$key], "Process")
}
Push-Location $root
try {
  Write-Host "Starting PhonePe SANDBOX with local orionix_phonepe_test. Shiprocket and admin emails are disabled."
  npm run dev
} finally {
  Pop-Location
  foreach ($key in $settings.Keys) { [Environment]::SetEnvironmentVariable($key, $previous[$key], "Process") }
}

# Stops only the test emulator started by tests/start-emulator.sh (project demo-wedo), with everything it started.
$ps = Get-CimInstance Win32_Process | Where-Object {
  ($_.Name -eq 'node.exe' -and $_.CommandLine -like '*emulators:start --project demo-wedo*') -or
  ($_.Name -eq 'java.exe' -and $_.CommandLine -like '*cloud-firestore-emulator*--project_id demo-wedo*') }
foreach ($p in $ps) { taskkill /PID $p.ProcessId /T /F 2>$null | Out-Null }
foreach ($i in 1..20) {
  $left = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*demo-wedo*' -and $_.Name -in 'node.exe','java.exe' }
  $port = Get-NetTCPConnection -State Listen -LocalPort 8181 -ErrorAction SilentlyContinue
  if (-not $left -and -not $port) { 'emulator stopped'; exit 0 }
  Start-Sleep 1
}
'emulator still running'; exit 1

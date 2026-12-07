<#
  Liga o TechStore como serviço do PC (Agendador de Tarefas do Windows).
  - Sobe no boot (antes do login), sem janela, e reinicia sozinho se cair.
  - Serve a pasta publicada por "npm run publicar:local" em http://127.0.0.1:8080.
  - O Tailscale Funnel (serviço do próprio Tailscale, também sobe no boot) expõe essa porta na internet com HTTPS.

  Uso (PowerShell como administrador):
    powershell -ExecutionPolicy Bypass -File scripts\servico-windows.ps1            # instala ou atualiza
    powershell -ExecutionPolicy Bypass -File scripts\servico-windows.ps1 -Remover   # remove
#>
param(
  [switch]$Remover,
  [int]$Porta = 8080
)
$ErrorActionPreference = 'Stop'
$Nome = 'TechStore'

if ($Remover) {
  Unregister-ScheduledTask -TaskName $Nome -Confirm:$false -ErrorAction SilentlyContinue
  Write-Host "Tarefa '$Nome' removida."
  exit 0
}

$Projeto = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Dados = Join-Path $env:LOCALAPPDATA 'TechStore'
$Site = Join-Path $Dados 'site'
$Log = Join-Path $Dados 'servidor.log'
$Node = (Get-Command node -ErrorAction Stop).Source

if (-not (Test-Path (Join-Path $Site 'index.html'))) {
  throw "Nada publicado em $Site. Rode 'npm run publicar:local' antes."
}

$Comando = "set PORTA=$Porta&& `"$Node`" `"$Projeto\scripts\servidor.ts`" `"$Site`" >> `"$Log`" 2>&1"
$Acao = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/d /c $Comando" -WorkingDirectory $Projeto
$Gatilho = New-ScheduledTaskTrigger -AtStartup
# S4U: roda com a sua conta, com ou sem login, sem guardar senha e sem janela.
$Conta = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType S4U -RunLevel Limited
$Ajustes = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
  -MultipleInstances IgnoreNew

Unregister-ScheduledTask -TaskName $Nome -Confirm:$false -ErrorAction SilentlyContinue
Register-ScheduledTask -TaskName $Nome -Action $Acao -Trigger $Gatilho -Principal $Conta -Settings $Ajustes `
  -Description 'TechStore: servidor estático do site (scripts/servidor.ts), exposto pelo Tailscale Funnel.' | Out-Null
Start-ScheduledTask -TaskName $Nome
Start-Sleep -Seconds 2

try {
  $r = Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:$Porta/" -TimeoutSec 5
  Write-Host "OK: tarefa '$Nome' instalada e respondendo (HTTP $($r.StatusCode)) em http://127.0.0.1:$Porta/"
} catch {
  Write-Warning "A tarefa foi criada, mas o servidor não respondeu ainda. Veja o log: $Log"
}

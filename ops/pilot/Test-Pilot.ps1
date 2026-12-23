# Local tests for Windows PowerShell 5.1, with synthetic data only.
$ErrorActionPreference = 'Stop'
$source = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'Pilot.ps1') -Raw
$errList=$null
$tokens=$null
$tree=[System.Management.Automation.Language.Parser]::ParseInput($source,[ref]$tokens,[ref]$errList)
if ($errList.Count) { throw ($errList | Out-String) }
foreach ($def in $tree.FindAll({param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst]},$true)){
    . ([scriptblock]::Create($def.Extent.Text))
}
$cmds=$tree.FindAll({param($node) $node -is [System.Management.Automation.Language.CommandAst]},$true)
foreach ($cmd in $cmds){
    if ($cmd.GetCommandName() -match '^(Remove-|Restart-|Stop-|Start-VM$|Set-Net|Disable-|Enable-|Clear-|Format-Volume|Invoke-|New-NetFirewallRule|shutdown|logoff)') { throw 'Unexpected operation' }
}
function Assert-PilotFailure([scriptblock] $Action, [string] $Pattern) {
    try { & $Action } catch { if ($_.Exception.Message -match $Pattern) {return}; throw }
    throw "Expected refusal: $Pattern"
}
Test-PilotSubnet '172.28.91.0/24' @('0.0.0.0/0','172.28.90.0/24','172.28.92.0/24','10.0.0.0/8')
foreach($route in '172.28.91.0/24','172.28.91.100/32','172.28.0.0/16','172.16.0.0/12','172.28.91.128/25'){
    Assert-PilotFailure { Test-PilotSubnet '172.28.91.0/24' @($route) } 'overlaps'
}
foreach($sub in '192.168.0.5/24','1.2.3.0/24','10.0.500.0/24','172.32.3.0/24','10.10.10.0/16','10.0.01.0/24',''){
    Assert-PilotFailure { Test-PilotSubnet $sub @() } 'Invalid|Specify'
}
function Get-Process { foreach ($p in $processList){ [pscustomobject]@{ProcessName=$p} } }
function quser.exe { $script:LASTEXITCODE=0; $sessions }
function Read-Host { 'cancel' }
$sessions=@('header','>admin')
$processList=@('system')
Assert-PilotIdle
$processList=@('system','1cv8c')
Assert-PilotFailure {Assert-PilotIdle} '1C processes'
$processList=@('system')
$sessions=@('header','>admin','user')
Assert-PilotFailure {Assert-PilotIdle} 'administrator'
$sessions=@('header','user')
Assert-PilotFailure {Assert-PilotIdle} 'administrator'
Assert-PilotFailure {Assert-PilotConfirmation 'INSTALL-HYPERV'} 'Cancelled'
Assert-PilotFailure {Assert-PilotImage 'bad.iso'} 'ISO path'
function Get-CimInstance([string] $ClassName) {
    switch ($ClassName) {
        'Win32_OperatingSystem' {[pscustomobject]@{ProductType=3;BuildNumber='26100';Caption='Sandbox';FreePhysicalMemory=32MB;DataExecutionPrevention_Available=$true}}
        'Win32_ComputerSystem' {[pscustomobject]@{HypervisorPresent=$false}}
        'Win32_Processor' {[pscustomobject]@{VirtualizationFirmwareEnabled=$true;SecondLevelAddressTranslationExtensions=$true}}
        default {throw "unexpected $ClassName"}
    }
}
function Get-WindowsFeature { [pscustomobject]@{Installed=$false;InstallState='Available'} }
function Get-Volume { [pscustomobject]@{DriveLetter='C';SizeRemaining=400GB;DriveType='Fixed';HealthStatus='Healthy'} }
function Install-WindowsFeature {throw 'unexpected install'}
function New-VMSwitch {throw 'unexpected switch'}
function New-VM {throw 'unexpected VM'}
# In the simulated host only, accept the test runner's edition.
$simulated = [scriptblock]::Create($source.Replace('$PSVersionTable.PSEdition','"Desktop"'))
$check = & $simulated | Out-String
if ($check -notmatch 'Check only' -or $check -notmatch 'Sandbox') { throw $check }
Assert-PilotFailure {& $simulated -Stage InstallRole -ExpectedHost 'not-the-host'} 'Host name mismatch'
Write-Output 'OK: parse, read-only default, host guard, sessions, 1C, cancellation, path guard and 13 subnet checks.'

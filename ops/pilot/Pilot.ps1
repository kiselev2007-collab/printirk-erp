#requires -Version 5.1
# PRINTIRK pilot. Run locally in Windows PowerShell on the intended host.
# Check is read-only. No stage restarts Windows or starts a VM.
[CmdletBinding()]
param(
    [ValidateSet('Check','InstallRole','CreateVM','Network','Verify')]
    [string] $Stage = 'Check',
    [string] $ExpectedHost,
    [string] $IsoPath,
    [string] $Subnet,
    [switch] $RestoreVerified,
    [switch] $MaintenanceApproved
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2
$vmName = 'PRINTIRK-Pilot'
$switchName = 'PRINTIRK-Internal'
$natName = 'PRINTIRK-NAT'
$isoHash = '97f3d7ffb032c3eb3b23d2c8be9cc76e60c2c1f2c0146ba5ba9fe01cafae0fd8'
$ram = 16GB
$disk = 150GB

function Get-PilotSpan([string] $Prefix) {
    if ($Prefix -notmatch '^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})/(\d{1,2})$') {
        throw 'Invalid IPv4 prefix.'
    }
    $bits = [int]$Matches[5]
    if ($bits -gt 32) { throw 'Invalid mask.' }
    $number = 0L
    foreach ($index in 1..4) {
        $octet = [int]$Matches[$index]
        if ($octet -gt 255) { throw 'Invalid IPv4 octet.' }
        $number = $number * 256 + $octet
    }
    $length = [math]::Pow(2,32-$bits)
    $begin = [math]::Floor($number/$length)*$length
    [pscustomobject]@{ First = $begin; Last = $begin+$length-1 }
}

function Test-PilotSubnet([string] $Prefix, [string[]] $Routes) {
    if ($Prefix -notmatch '^(10\.\d{1,3}|172\.(1[6-9]|2[0-9]|3[01])|192\.168)\.\d{1,3}\.0/24$' -or
        $Prefix -match '(^|\.)0\d') { throw 'Specify an unused private IPv4 network ending in .0/24.' }
    $target = Get-PilotSpan $Prefix
    foreach ($route in $Routes) {
        if ($route -eq '0.0.0.0/0') { continue }
        $span = Get-PilotSpan $route
        if ($span.First -le $target.Last -and $span.Last -ge $target.First) {
            throw "Network overlaps $route. Stop and consult the network administrator."
        }
    }
}

function Assert-PilotConfirmation([string] $Text) {
    if ($Text -cne (Read-Host "Type $Text to continue, or press Enter to cancel")) {
        throw 'Cancelled. No action taken.'
    }
}

function Get-PilotClients {
    @(Get-Process | Where-Object { $_.ProcessName -match '^1cv8' }).Count
}

function Assert-PilotIdle {
    if ((Get-PilotClients) -gt 0) { throw '1C processes are still running. Do not force users off.' }
    $sessionList = @(quser.exe 2>&1)
    if ($LASTEXITCODE -ne 0 -or $sessionList.Count -ne 2 -or
        $sessionList[1] -notmatch '^\s*>') {
        throw 'Cannot confirm that only the current administrator is logged in. Check quser.'
    }
}

function Assert-PilotReady {
    if (-not $role.Installed -or -not $hypervisor -or (Get-Service vmms).Status -ne 'Running') {
        throw 'Hyper-V not ready. Check the role, host restart and VMMS.'
    }
    Import-Module Hyper-V -ErrorAction Stop
}

function Assert-PilotImage([string] $File) {
    if (-not $File -or $File -notmatch '^[a-zA-Z]:\\.+\.iso$' -or
        -not (Test-Path -LiteralPath $File -PathType Leaf)) { throw 'Supply a local Ubuntu Server ISO path.' }
    if ((Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash -ne $isoHash) {
        throw 'Wrong ISO. Expected the original Ubuntu Server 24.04.5 LTS amd64 image.'
    }
}

if ($PSVersionTable.PSEdition -ne 'Desktop' -or -not [Environment]::Is64BitProcess) {
    throw 'Open 64-bit Windows PowerShell 5.1.'
}
$os = Get-CimInstance Win32_OperatingSystem
if ($os.ProductType -ne 3 -or [int]$os.BuildNumber -ne 26100) {
    throw 'This pilot targets Windows Server 2025 (build 26100), not a workstation or domain controller.'
}
$role = Get-WindowsFeature -Name Hyper-V
$hypervisor = (Get-CimInstance Win32_ComputerSystem).HypervisorPresent
$cpu = @(Get-CimInstance Win32_Processor)
$pending = (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending') -or
           (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired')
$freeRam = $os.FreePhysicalMemory * 1KB
$freeDisk = (Get-Volume -DriveLetter ($env:SystemDrive[0])).SizeRemaining

if ($Stage -eq 'Check') {
    [pscustomobject]@{
        HostName = $env:COMPUTERNAME
        Windows = $os.Caption
        HyperV = $role.InstallState
        HypervisorRunning = $hypervisor
        FirmwareVirtualization = $cpu.VirtualizationFirmwareEnabled
        SLAT = $cpu.SecondLevelAddressTranslationExtensions
        DEP = $os.DataExecutionPrevention_Available
        UpdateOrServicingRestart = $pending
        FreeMemoryGiB = [math]::Round($freeRam/1GB,1)
        SystemDiskFreeGiB = [math]::Round($freeDisk/1GB,1)
        Clients1C = Get-PilotClients
    } | Format-List
    Get-Volume | Where-Object DriveLetter | Format-Table DriveLetter,HealthStatus,DriveType
    Write-Output 'Check only. Backup integrity and maintenance window require a separate review.'
    return
}
if (-not $ExpectedHost -or $ExpectedHost -ne $env:COMPUTERNAME) { throw 'Host name mismatch.' }
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Open Windows PowerShell as administrator.'
}
if ($Stage -eq 'Verify') {
    Assert-PilotReady
    Get-VM -Name $vmName | Format-Table Name,State,Generation,ProcessorCount,MemoryStartup
    Get-VMHardDiskDrive -VMName $vmName | Select-Object -ExpandProperty Path | ForEach-Object {
        Get-VHD -Path $_ | Format-Table VhdType,Size,FileSize
    }
    Get-VMFirmware -VMName $vmName | Format-Table SecureBoot,SecureBootTemplate
    Get-VMNetworkAdapter -VMName $vmName | Format-Table Name,SwitchName,Status
    Get-NetNat | Where-Object Name -eq $natName | Format-Table Name,InternalIPInterfaceAddressPrefix,Active
    return
}
if (-not $RestoreVerified -or -not $MaintenanceApproved) {
    throw 'Confirm a tested independent restore and approved maintenance before making changes.'
}
if ($pending) { throw 'A servicing or update restart is pending. Resolve separately.' }

if ($Stage -eq 'InstallRole') {
    if ($role.Installed) { Write-Output 'Hyper-V is already installed. No changes.'; return }
    if (-not $hypervisor -and (-not $os.DataExecutionPrevention_Available -or
        $cpu.VirtualizationFirmwareEnabled -contains $false -or
        $cpu.SecondLevelAddressTranslationExtensions -contains $false)) {
        throw 'Check DEP, SLAT and virtualization in firmware.'
    }
    Assert-PilotIdle
    Assert-PilotConfirmation 'INSTALL-HYPERV'
    Assert-PilotIdle
    $result = Install-WindowsFeature -Name Hyper-V -IncludeManagementTools -Restart:$false
    $result | Format-List Success,RestartNeeded,ExitCode
    if (-not $result.Success) { throw 'Role installation failed. Review Server Manager.' }
    Write-Output 'STOP. Check sessions and arrange a separate host restart with the administrator.'
    return
}

Assert-PilotReady
$root = Join-Path $env:ProgramData 'Microsoft\Windows\Hyper-V\PRINTIRK-Pilot'
$vhd = Join-Path $root 'Pilot.vhdx'
if ($Stage -eq 'CreateVM') {
    if (@(Get-VM | Where-Object Name -eq $vmName).Count -or (Test-Path -LiteralPath $root)) {
        throw 'VM or directory already exists. Inspect it before retrying. Nothing overwritten.'
    }
    if ([IO.Path]::GetPathRoot($root) -ne ($env:SystemDrive + '\')) { throw 'ProgramData is on another drive.' }
    if ($freeRam -lt ($ram + 8GB) -or $freeDisk -lt ($disk + $ram + 50GB)) {
        throw 'Review host capacity. Pilot margin: 24 GiB free RAM and 216 GiB free disk.'
    }
    Assert-PilotImage $IsoPath
    Assert-PilotConfirmation 'CREATE-PILOT'
    New-Item -Path $root -ItemType Directory | Out-Null
    New-VM -Name $vmName -Generation 2 -MemoryStartupBytes $ram -Path $root -NewVHDPath $vhd -NewVHDSizeBytes $disk | Out-Null
    Set-VMProcessor -VMName $vmName -Count 4
    Set-VM -Name $vmName -AutomaticStartAction Nothing -AutomaticStopAction ShutDown -AutomaticCheckpointsEnabled $false
    $dvd = Add-VMDvdDrive -VMName $vmName -Path $IsoPath -Passthru
    Set-VMFirmware -VMName $vmName -EnableSecureBoot On -SecureBootTemplate MicrosoftUEFICertificateAuthority -FirstBootDevice $dvd
    Write-Output 'Pilot VM created, powered off. Verify before connecting a network or starting.'
    return
}

if ($Stage -eq 'Network') {
    $vm = Get-VM -Name $vmName
    $nic = @(Get-VMNetworkAdapter -VMName $vmName)
    $drives = @(Get-VMHardDiskDrive -VMName $vmName)
    if ($vm.State -ne 'Off' -or $vm.Generation -ne 2 -or $drives.Count -ne 1 -or
        $drives[0].Path -ne $vhd -or $nic.Count -ne 1 -or $nic[0].SwitchName) {
        throw 'Expected the powered-off pilot VM with one disconnected NIC and its original disk.'
    }
    if (@(Get-NetNat).Count -or @(Get-VMSwitch | Where-Object Name -eq $switchName).Count) {
        throw 'Existing NAT or switch detected. Do not delete it. Review with the administrator.'
    }
    $routes = @(Get-NetRoute -AddressFamily IPv4 | Select-Object -ExpandProperty DestinationPrefix)
    Test-PilotSubnet $Subnet $routes
    $prefix = $Subnet -replace '0/24$',''
    $gateway = $prefix + '1'
    Write-Output "Internal switch and NAT: $Subnet. Host: $gateway. Guest: $($prefix)2/24."
    Assert-PilotConfirmation 'CREATE-INTERNAL-NAT'
    New-VMSwitch -Name $switchName -SwitchType Internal | Out-Null
    $adapter = $null
    for ($attempt = 0; $attempt -lt 15; $attempt++) {
        $adapter = Get-NetAdapter -Name "vEthernet ($switchName)" -ErrorAction SilentlyContinue
        if ($adapter) { break }
        Start-Sleep -Seconds 1
    }
    if (-not $adapter) { throw 'Switch exists but its host NIC is not ready. Inspect manually.' }
    New-NetIPAddress -InterfaceIndex $adapter.ifIndex -IPAddress $gateway -PrefixLength 24 | Out-Null
    New-NetNat -Name $natName -InternalIPInterfaceAddressPrefix $Subnet | Out-Null
    Connect-VMNetworkAdapter -VMNetworkAdapter $nic[0] -SwitchName $switchName
    Write-Output 'Check RDP, normal network access and Verify before starting the guest.'
}

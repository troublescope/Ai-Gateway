[CmdletBinding()]
param([string]$GatewayUrl,[string]$AccessKey)
$ErrorActionPreference='Stop'
if(-not $GatewayUrl){$GatewayUrl=Read-Host 'Gateway URL, e.g. https://name.account.workers.dev'}
$uri=$null
if(-not [Uri]::TryCreate($GatewayUrl,[UriKind]::Absolute,[ref]$uri) -or $uri.Scheme -ne 'https' -or -not $uri.Host){throw 'Gateway URL must be a full HTTPS URL.'}
if(-not $AccessKey){
  $secure=Read-Host 'Gateway access key (a group allowed by AIG_DIAGNOSTICS_GROUPS; MAX or ULTRA by default)' -AsSecureString
  $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try{$AccessKey=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)}
}
$target=$GatewayUrl.TrimEnd('/')+'/health'
Invoke-RestMethod -Uri $target -Headers @{Authorization="Bearer $AccessKey"} | ConvertTo-Json -Depth 30


# One-time local setup. Never put the Root secret in the app's .env file.
param([string]$AdminKey)
$ErrorActionPreference = 'Stop'
$settings = node --env-file="$PSScriptRoot/.env" -e "console.log(JSON.stringify([process.env.CLOUDINARY_CLOUD_NAME,process.env.CLOUDINARY_API_KEY]))" | ConvertFrom-Json
$cloud, $appKey = $settings
if ($cloud -notmatch '^[a-zA-Z0-9_-]+$' -or $appKey -notmatch '^\d+$') { throw 'Check the backend Cloudinary settings.' }
$rootKey = if ($AdminKey) { $AdminKey } else { (Read-Host 'Paste the numeric API Key from the Root row').Trim() }
if ($rootKey -notmatch '^\d+$' -or $rootKey -eq $appKey) { throw 'Use the separate Root key for setup.' }
if ($AdminKey) {
    Add-Type -AssemblyName System.Windows.Forms
    $dialog = New-Object System.Windows.Forms.Form
    $dialog.Text = 'PropView - Cloudinary folder access'
    $dialog.ClientSize = [Drawing.Size]::new(510,165)
    $dialog.StartPosition = 'CenterScreen'
    $dialog.TopMost = $true
    $label = New-Object System.Windows.Forms.Label
    $label.SetBounds(16,12,480,60)
    $label.Text = "Grant the app key ending in $($appKey.Substring($appKey.Length-4)) Manager access to $cloud/propview only (includes delete, download and internal sharing).$([Environment]::NewLine)Paste the Root API Secret for the key ending in $($rootKey.Substring($rootKey.Length-4))."
    $inputBox = New-Object System.Windows.Forms.TextBox
    $inputBox.UseSystemPasswordChar = $true
    $inputBox.SetBounds(16,76,475,25)
    $grant = New-Object System.Windows.Forms.Button
    $grant.Text = 'Grant folder access'
    $grant.SetBounds(210,115,170,32)
    $grant.DialogResult = 'OK'
    $cancel = New-Object System.Windows.Forms.Button
    $cancel.Text = 'Cancel'
    $cancel.SetBounds(390,115,100,32)
    $cancel.DialogResult = 'Cancel'
    $dialog.CancelButton = $cancel
    $dialog.Controls.AddRange(@($label,$inputBox,$grant,$cancel))
    try {
        if ($dialog.ShowDialog() -ne 'OK' -or !$inputBox.Text.Trim()) { Write-Host 'Cancelled'; exit 1 }
        $secret = ConvertTo-SecureString $inputBox.Text.Trim() -AsPlainText -Force
    } finally { $inputBox.Clear(); $dialog.Dispose() }
} else {
    $secret = Read-Host 'Paste the Root API Secret (hidden)' -AsSecureString
}
$stage = 'Reading folders'
$bytes = $null
try {
    if ($secret.Length -eq 0) { throw 'No secret was entered.' }
    $credential = [PSCredential]::new($rootKey, $secret)
    $password = $credential.GetNetworkCredential().Password.Trim()
    if ($password -match '^\d+$' -or $password -match '^\*+$') {
        Write-Host 'You pasted a number or masked placeholder. Copy the actual API Secret from the Root row.' -ForegroundColor Red
        exit 1
    }
    $bytes = [Text.Encoding]::UTF8.GetBytes($rootKey + ':' + $password)
    $password = $null
    $headers = @{Authorization = 'Basic ' + [Convert]::ToBase64String($bytes)}
    $base = "https://api.cloudinary.com/v1_1/$cloud"
    $page = Invoke-RestMethod -Uri "$base/folders?max_results=100" -Headers $headers -MaximumRedirection 0
    $folder = $page.folders | Where-Object { $_.path -ceq 'propview' }
    if (!$folder) { throw 'No top-level folder named exactly propview was found. Check capitalization and folder location.' }
    if (!$folder.external_id) { throw 'Cloudinary returned the folder without an external_id.' }
    $body = @{
        principal = @{id = $appKey; type = 'apiKey'}
        operation = 'add'
        roles = @('cld::role::folder::manager')
    } | ConvertTo-Json -Depth 4
    $url = "$base/folder_operations/invite/$($folder.external_id)"
    if ($AdminKey -or (Read-Host "Grant the app key ending in $($appKey.Substring($appKey.Length-4)) Manager access to $cloud/propview? Type YES") -ceq 'YES') {
        $stage = 'Granting Manager access'
        Invoke-RestMethod -Uri $url -Headers $headers -Method Post -ContentType 'application/json' -Body $body -MaximumRedirection 0 | Out-Null
        Write-Host 'Folder permission request accepted. Test the PropView upload now.'
    }
} catch {
    $status = [int]$_.Exception.Response.StatusCode
    $hint = switch ($status) {
        401 { 'Check that the key and secret were copied from the same Root row.' }
        403 { 'Cloudinary denied permission. Check the key role and product environment.' }
        404 { 'Cloudinary could not find the requested resource.' }
        0 { 'Check the network and that propview is a top-level folder with that exact lowercase spelling.' }
        default { 'Cloudinary rejected the request.' }
    }
    Write-Host "Setup failed during: $stage. Status $status. $hint" -ForegroundColor Red
    exit 1
} finally {
    if ($bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
    $password = $headers = $credential = $null
    $secret.Dispose()
}

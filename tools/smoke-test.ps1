<#
  End-to-end smoke test for the EduCenter API.
  Builds and starts the API (SQLite by default, so nothing touches your SQL Server),
  exercises every module with the Admin and Employee accounts, then stops the API.

  Usage (from the repository root):
    powershell -ExecutionPolicy Bypass -File tools\smoke-test.ps1
    powershell -ExecutionPolicy Bypass -File tools\smoke-test.ps1 -Provider SqlServer -ConnectionString "Server=.;Database=EduCenter_SmokeTest;Trusted_Connection=True;TrustServerCertificate=True"
#>
param(
  [string]$BaseUrl = "http://localhost:5055",
  [ValidateSet("Sqlite", "SqlServer")][string]$Provider = "Sqlite",
  [string]$ConnectionString = ""
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$api = Join-Path $root "backend\EduCenter.Api"
$log = Join-Path $PSScriptRoot "smoke-test-$Provider.log"
$results = New-Object System.Collections.Generic.List[string]
$script:failed = 0

function Write-Log([string]$line) { $results.Add($line); Write-Host $line }

function Invoke-Api([string]$Method, [string]$Path, [string]$Token, $Body) {
  $headers = @{}
  if ($Token) { $headers["Authorization"] = "Bearer $Token" }
  $params = @{ Uri = "$BaseUrl$Path"; Method = $Method; Headers = $headers; UseBasicParsing = $true }
  if ($null -ne $Body) {
    $params["ContentType"] = "application/json; charset=utf-8"
    $params["Body"] = [System.Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Depth 10 -Compress))
  }
  try {
    $r = Invoke-WebRequest @params
    $text = if ($r.RawContentStream) { [System.Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray()) } else { $r.Content }
    return [pscustomobject]@{ Status = [int]$r.StatusCode; Body = $text }
  } catch {
    $resp = $_.Exception.Response
    if ($resp) { return [pscustomobject]@{ Status = [int]$resp.StatusCode; Body = "$($_.ErrorDetails.Message)" } }
    return [pscustomobject]@{ Status = 0; Body = $_.Exception.Message }
  }
}

function Check([string]$Name, $Res, [int[]]$Expected) {
  $ok = $Expected -contains $Res.Status
  if (-not $ok) { $script:failed++ }
  $line = "{0} [{1}] {2}" -f $(if ($ok) { "PASS" } else { "FAIL" }), $Res.Status, $Name
  if (-not $ok -and $Res.Body) { $line += " :: " + ($Res.Body.Substring(0, [Math]::Min(600, $Res.Body.Length))) }
  Write-Log $line
  if ($Res.Body -and $Res.Status -ge 200 -and $Res.Status -lt 300) {
    try { return $Res.Body | ConvertFrom-Json } catch { return $null }
  }
  return $null
}

function Enc([string]$s) { [uri]::EscapeDataString($s) }

# ---------- build & start ----------
Write-Log "== Building API =="
Push-Location $api
dotnet build -c Debug --nologo -v q | Out-Host
if ($LASTEXITCODE -ne 0) { Pop-Location; Write-Log "BUILD FAILED"; $results | Set-Content -Encoding UTF8 $log; exit 1 }
Pop-Location

if ($Provider -eq "Sqlite") {
  $dbFile = Join-Path $env:TEMP "educenter-smoke.db"
  Remove-Item $dbFile -ErrorAction SilentlyContinue
  $env:ConnectionStrings__Sqlite = "Data Source=$dbFile"
} elseif ($ConnectionString) {
  $env:ConnectionStrings__SqlServer = $ConnectionString
}
$env:Database__Provider = $Provider
$env:ASPNETCORE_URLS = $BaseUrl
$env:ASPNETCORE_ENVIRONMENT = "Development"
$env:Seed__DemoData = "true"

$dll = Join-Path $api "bin\Debug\net10.0\EduCenter.Api.dll"
$proc = Start-Process dotnet -ArgumentList "`"$dll`"" -WorkingDirectory $api -PassThru -NoNewWindow `
  -RedirectStandardOutput (Join-Path $PSScriptRoot "api-out-$Provider.log") -RedirectStandardError (Join-Path $PSScriptRoot "api-err-$Provider.log")

Write-Log "== Waiting for API ($Provider) at $BaseUrl =="
$ready = $false
for ($i = 0; $i -lt 90; $i++) {
  Start-Sleep -Seconds 1
  if ($proc.HasExited) { break }
  $r = Invoke-Api GET "/swagger/v1/swagger.json" $null $null
  if ($r.Status -eq 200) { $ready = $true; break }
}
if (-not $ready) {
  Write-Log "API DID NOT START"
  Get-Content (Join-Path $PSScriptRoot "api-out-$Provider.log") -Tail 40 | ForEach-Object { Write-Log "  out> $_" }
  Get-Content (Join-Path $PSScriptRoot "api-err-$Provider.log") -Tail 40 | ForEach-Object { Write-Log "  err> $_" }
  if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force }
  $results | Set-Content -Encoding UTF8 $log
  exit 1
}

try {
  # ---------- auth ----------
  Write-Log "== Auth =="
  Check "anonymous request is rejected" (Invoke-Api GET "/api/students" $null $null) 401 | Out-Null
  Check "wrong password" (Invoke-Api POST "/api/auth/login" $null @{ userName = "admin"; password = "nope" }) 401 | Out-Null
  $admin = (Check "admin login" (Invoke-Api POST "/api/auth/login" $null @{ userName = "admin"; password = "Admin@123" }) 200).token
  $emp = (Check "employee login" (Invoke-Api POST "/api/auth/login" $null @{ userName = "employee"; password = "Employee@123" }) 200).token
  Check "me" (Invoke-Api GET "/api/auth/me" $admin $null) 200 | Out-Null

  # ---------- reads (admin) ----------
  Write-Log "== Reads =="
  $dash = Check "dashboard (admin)" (Invoke-Api GET "/api/dashboard" $admin $null) 200
  if ($null -eq $dash.incomeThisMonth) { $script:failed++; Write-Log "FAIL admin dashboard has no financial figures" }
  Check "users" (Invoke-Api GET "/api/users" $admin $null) 200 | Out-Null
  Check "teachers" (Invoke-Api GET "/api/teachers" $admin $null) 200 | Out-Null
  Check "teachers search" (Invoke-Api GET "/api/teachers?search=$(Enc 'رياضيات')" $admin $null) 200 | Out-Null
  Check "students paged" (Invoke-Api GET "/api/students?page=1&pageSize=5" $admin $null) 200 | Out-Null
  Check "students search" (Invoke-Api GET "/api/students?search=$(Enc 'محمد')&active=true" $admin $null) 200 | Out-Null
  Check "students by group" (Invoke-Api GET "/api/students?groupId=1" $admin $null) 200 | Out-Null
  Check "grade levels" (Invoke-Api GET "/api/students/grade-levels" $admin $null) 200 | Out-Null
  Check "student details" (Invoke-Api GET "/api/students/1/details" $admin $null) 200 | Out-Null
  Check "student by code" (Invoke-Api GET "/api/students/by-code/st-00001" $admin $null) 200 | Out-Null
  Check "groups" (Invoke-Api GET "/api/groups?active=true" $admin $null) 200 | Out-Null
  Check "groups today" (Invoke-Api GET "/api/groups/today" $admin $null) 200 | Out-Null
  Check "group details" (Invoke-Api GET "/api/groups/1/details" $admin $null) 200 | Out-Null
  Check "sessions" (Invoke-Api GET "/api/sessions?groupId=1" $admin $null) 200 | Out-Null
  Check "attendance sheet" (Invoke-Api GET "/api/sessions/1" $admin $null) 200 | Out-Null
  Check "payments" (Invoke-Api GET "/api/payments?page=1&pageSize=10&search=R-" $admin $null) 200 | Out-Null
  Check "unpaid" (Invoke-Api GET "/api/payments/unpaid" $admin $null) 200 | Out-Null
  Check "expenses" (Invoke-Api GET "/api/expenses" $admin $null) 200 | Out-Null
  Check "exams" (Invoke-Api GET "/api/exams?groupId=1" $admin $null) 200 | Out-Null
  Check "exam sheet" (Invoke-Api GET "/api/exams/1/results" $admin $null) 200 | Out-Null
  Check "financial report" (Invoke-Api GET "/api/reports/financial" $admin $null) 200 | Out-Null
  Check "missing student -> 404" (Invoke-Api GET "/api/students/99999" $admin $null) 404 | Out-Null

  # ---------- writes (admin) ----------
  Write-Log "== Writes =="
  $today = (Get-Date).ToString("yyyy-MM-dd")
  $t = Check "create teacher" (Invoke-Api POST "/api/teachers" $admin @{ fullName = "أ. تجربة"; phone = "01099999999"; subject = "كيمياء"; sharePercentage = 50; isActive = $true }) 201
  $days = "السبت,الأحد,الاثنين,الثلاثاء,الأربعاء,الخميس,الجمعة"
  $g = Check "create group" (Invoke-Api POST "/api/groups" $admin @{ name = "كيمياء - تجربة"; teacherId = $t.id; subject = "كيمياء"; gradeLevel = "الصف الثالث الثانوي"; monthlyFee = 200; capacity = 2; scheduleDays = $days; startTime = "10:00:00"; endTime = "11:30:00"; room = "A"; isActive = $true }) 201
  Check "invalid group times -> 400" (Invoke-Api POST "/api/groups" $admin @{ name = "x"; teacherId = $t.id; subject = "x"; gradeLevel = "x"; monthlyFee = 1; capacity = 1; scheduleDays = "السبت"; startTime = "12:00:00"; endTime = "11:00:00"; isActive = $true }) 400 | Out-Null
  $s = Check "create student (+enroll)" (Invoke-Api POST "/api/students" $admin @{ fullName = "طالب تجربة"; phone = "01288888888"; parentPhone = "01177777777"; gradeLevel = "الصف الثالث الثانوي"; isActive = $true; groupIds = @($g.id) }) 201
  Check "duplicate phone -> 400" (Invoke-Api POST "/api/students" $admin @{ fullName = "مكرر"; phone = "01288888888"; gradeLevel = "x"; isActive = $true }) 400 | Out-Null
  Check "update student" (Invoke-Api PUT "/api/students/$($s.id)" $admin @{ fullName = "طالب تجربة معدل"; phone = "01288888888"; gradeLevel = "الصف الثالث الثانوي"; school = "مدرسة"; isActive = $true }) 200 | Out-Null
  Check "enroll existing student" (Invoke-Api POST "/api/groups/$($g.id)/students" $admin @{ studentId = 1 }) 204 | Out-Null
  Check "enroll over capacity -> 400" (Invoke-Api POST "/api/groups/$($g.id)/students" $admin @{ studentId = 2 }) 400 | Out-Null
  Check "today includes new group" (Invoke-Api GET "/api/groups/today" $admin $null) 200 | Out-Null

  $sess = Check "create session" (Invoke-Api POST "/api/sessions" $admin @{ groupId = $g.id; date = $today; topic = "حصة تجريبية" }) 201
  Check "create same session again returns existing" (Invoke-Api POST "/api/sessions" $admin @{ groupId = $g.id; date = $today }) 200 | Out-Null
  Check "save attendance" (Invoke-Api PUT "/api/sessions/$($sess.id)/attendance" $admin @{ items = @(@{ studentId = $s.id; status = "Absent" }, @{ studentId = 1; status = "Late"; notes = "10 دقائق" }) }) 200 | Out-Null
  Check "quick attendance by code" (Invoke-Api POST "/api/sessions/quick-attendance" $admin @{ sessionId = $sess.id; studentCode = $s.code }) 200 | Out-Null
  Check "quick attendance not enrolled -> 400" (Invoke-Api POST "/api/sessions/quick-attendance" $admin @{ sessionId = $sess.id; studentCode = "ST-00002" }) 400 | Out-Null

  $now = Get-Date
  $p = Check "collect payment" (Invoke-Api POST "/api/payments" $admin @{ studentId = $s.id; groupId = $g.id; year = $now.Year; month = $now.Month; amount = 180; discount = 20; method = "Cash"; notes = "تجربة" }) 201
  Check "duplicate payment -> 400" (Invoke-Api POST "/api/payments" $admin @{ studentId = $s.id; groupId = $g.id; year = $now.Year; month = $now.Month; amount = 200; discount = 0; method = "Cash" }) 400 | Out-Null
  Check "payment for non-enrolled -> 400" (Invoke-Api POST "/api/payments" $admin @{ studentId = 3; groupId = $g.id; year = $now.Year; month = $now.Month; amount = 200; discount = 0; method = "Cash" }) 400 | Out-Null
  Check "payments by student" (Invoke-Api GET "/api/payments?studentId=$($s.id)&from=$today&to=$today" $admin $null) 200 | Out-Null
  Check "unpaid filtered" (Invoke-Api GET "/api/payments/unpaid?groupId=$($g.id)&year=$($now.Year)&month=$($now.Month)" $admin $null) 200 | Out-Null

  Check "teacher payment without teacher -> 400" (Invoke-Api POST "/api/expenses" $admin @{ category = "TeacherPayment"; description = "x"; amount = 10; date = $today }) 400 | Out-Null
  $e = Check "create expense" (Invoke-Api POST "/api/expenses" $admin @{ category = "TeacherPayment"; description = "دفعة مستحقات"; amount = 50; date = $today; teacherId = $t.id }) 201
  Check "update expense" (Invoke-Api PUT "/api/expenses/$($e.id)" $admin @{ category = "TeacherPayment"; description = "دفعة مستحقات"; amount = 60; date = $today; teacherId = $t.id }) 200 | Out-Null
  Check "expenses filtered" (Invoke-Api GET "/api/expenses?from=$today&to=$today&category=TeacherPayment" $admin $null) 200 | Out-Null

  $x = Check "create exam" (Invoke-Api POST "/api/exams" $admin @{ groupId = $g.id; title = "اختبار تجريبي"; date = $today; maxScore = 20 }) 201
  Check "save results" (Invoke-Api PUT "/api/exams/$($x.id)/results" $admin @{ items = @(@{ studentId = $s.id; score = 18 }, @{ studentId = 1; score = $null; notes = "غائب" }) }) 200 | Out-Null
  Check "score above max -> 400" (Invoke-Api PUT "/api/exams/$($x.id)/results" $admin @{ items = @(@{ studentId = $s.id; score = 25 }) }) 400 | Out-Null
  Check "lower max below a score -> 400" (Invoke-Api PUT "/api/exams/$($x.id)" $admin @{ groupId = $g.id; title = "اختبار تجريبي"; date = $today; maxScore = 10 }) 400 | Out-Null
  Check "exams list with average" (Invoke-Api GET "/api/exams?groupId=$($g.id)" $admin $null) 200 | Out-Null

  $rep = Check "financial report (range)" (Invoke-Api GET "/api/reports/financial?from=$today&to=$today" $admin $null) 200
  if ($rep -and $rep.totalIncome -lt 180) { $script:failed++; Write-Log "FAIL report income should include the new payment" }
  Check "student details (new)" (Invoke-Api GET "/api/students/$($s.id)/details" $admin $null) 200 | Out-Null
  Check "group details (new)" (Invoke-Api GET "/api/groups/$($g.id)/details" $admin $null) 200 | Out-Null

  # ---------- employee permissions ----------
  Write-Log "== Employee role =="
  $edash = Check "dashboard (employee)" (Invoke-Api GET "/api/dashboard" $emp $null) 200
  if ($null -ne $edash.incomeThisMonth) { $script:failed++; Write-Log "FAIL employee can see financial figures" }
  Check "employee: expenses -> 403" (Invoke-Api GET "/api/expenses" $emp $null) 403 | Out-Null
  Check "employee: users -> 403" (Invoke-Api GET "/api/users" $emp $null) 403 | Out-Null
  Check "employee: reports -> 403" (Invoke-Api GET "/api/reports/financial" $emp $null) 403 | Out-Null
  Check "employee: create teacher -> 403" (Invoke-Api POST "/api/teachers" $emp @{ fullName = "x"; phone = "1"; subject = "x"; sharePercentage = 1 }) 403 | Out-Null
  Check "employee: delete payment -> 403" (Invoke-Api DELETE "/api/payments/$($p.id)" $emp $null) 403 | Out-Null
  Check "employee: delete student -> 403" (Invoke-Api DELETE "/api/students/$($s.id)" $emp $null) 403 | Out-Null
  $s2 = Check "employee: create student" (Invoke-Api POST "/api/students" $emp @{ fullName = "طالب الموظف"; phone = "01066666666"; gradeLevel = "الصف الثاني الثانوي"; isActive = $true; groupIds = @(2) }) 201
  Check "employee: collect payment" (Invoke-Api POST "/api/payments" $emp @{ studentId = $s2.id; groupId = 2; year = $now.Year; month = $now.Month; amount = 250; discount = 0; method = "Wallet" }) 201 | Out-Null
  Check "employee: take attendance" (Invoke-Api POST "/api/sessions" $emp @{ groupId = 2; date = $today }) 200, 201 | Out-Null
  Check "employee: unenroll" (Invoke-Api DELETE "/api/groups/2/students/$($s2.id)" $emp $null) 204 | Out-Null
  Check "employee: change own password" (Invoke-Api POST "/api/auth/change-password" $emp @{ currentPassword = "Employee@123"; newPassword = "Employee@123" }) 204 | Out-Null

  # ---------- users & deletes (admin) ----------
  Write-Log "== Users & deletes =="
  $u = Check "create user" (Invoke-Api POST "/api/users" $admin @{ fullName = "موظف جديد"; userName = "Reception2"; password = "Pass@123"; role = "Employee" }) 201
  Check "duplicate username -> 400" (Invoke-Api POST "/api/users" $admin @{ fullName = "x"; userName = "reception2"; password = "Pass@123"; role = "Employee" }) 400 | Out-Null
  Check "new user can login" (Invoke-Api POST "/api/auth/login" $null @{ userName = "reception2"; password = "Pass@123" }) 200 | Out-Null
  Check "deactivate user" (Invoke-Api PUT "/api/users/$($u.id)" $admin @{ fullName = "موظف جديد"; role = "Employee"; isActive = $false }) 200 | Out-Null
  Check "inactive user login -> 403" (Invoke-Api POST "/api/auth/login" $null @{ userName = "reception2"; password = "Pass@123" }) 403 | Out-Null
  Check "reset password" (Invoke-Api POST "/api/users/$($u.id)/reset-password" $admin @{ newPassword = "NewPass1" }) 204 | Out-Null
  Check "delete user" (Invoke-Api DELETE "/api/users/$($u.id)" $admin $null) 204 | Out-Null
  Check "delete student with payments -> 400" (Invoke-Api DELETE "/api/students/$($s.id)" $admin $null) 400 | Out-Null
  Check "delete teacher with groups -> 400" (Invoke-Api DELETE "/api/teachers/$($t.id)" $admin $null) 400 | Out-Null
  Check "delete exam" (Invoke-Api DELETE "/api/exams/$($x.id)" $admin $null) 204 | Out-Null
  Check "delete session" (Invoke-Api DELETE "/api/sessions/$($sess.id)" $admin $null) 204 | Out-Null
  Check "delete payment" (Invoke-Api DELETE "/api/payments/$($p.id)" $admin $null) 204 | Out-Null
  Check "delete expense" (Invoke-Api DELETE "/api/expenses/$($e.id)" $admin $null) 204 | Out-Null
  Check "delete student" (Invoke-Api DELETE "/api/students/$($s.id)" $admin $null) 204 | Out-Null
  Check "delete group" (Invoke-Api DELETE "/api/groups/$($g.id)" $admin $null) 204 | Out-Null
  Check "delete teacher" (Invoke-Api DELETE "/api/teachers/$($t.id)" $admin $null) 204 | Out-Null
}
finally {
  if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force }
  $summary = if ($script:failed -eq 0) { "ALL CHECKS PASSED" } else { "$($script:failed) CHECK(S) FAILED" }
  Write-Log "== $summary =="
  $errLog = Join-Path $PSScriptRoot "api-err-$Provider.log"
  if ((Test-Path $errLog) -and (Get-Item $errLog).Length -gt 0) {
    Write-Log "== api stderr (tail) =="
    Get-Content $errLog -Tail 60 | ForEach-Object { Write-Log "  $_" }
  }
  $results | Set-Content -Encoding UTF8 $log
}
if ($script:failed -gt 0) { exit 1 }

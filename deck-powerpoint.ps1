param([Parameter(Mandatory)][string]$InputFile,[Parameter(Mandatory)][string]$OutputDir,[int]$MaxPages=30)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$app = $null
$doc = $null
$storedSecurity = $null
function Read-ShapeText($shapes, [int]$depth=0) {
  if ($depth -gt 5) { return }
  foreach ($shape in $shapes) {
    try {
      if ($shape.Type -eq 6) { Read-ShapeText $shape.GroupItems ($depth + 1) }
      if ($shape.HasTextFrame -eq -1 -and $shape.TextFrame.HasText -eq -1) { $shape.TextFrame.TextRange.Text }
      if ($shape.HasTable -eq -1) {
        $t = $shape.Table
        for ($r=1; $r -le [Math]::Min(50,$t.Rows.Count); $r++) {
          $cells = for ($c=1; $c -le [Math]::Min(20,$t.Columns.Count); $c++) { $t.Cell($r,$c).Shape.TextFrame.TextRange.Text }
          $cells -join ' | '
        }
      }
    } catch { }
  }
}
try {
  $app = New-Object -ComObject PowerPoint.Application
  $storedSecurity = $app.AutomationSecurity
  $app.AutomationSecurity = 3
  $doc = $app.Presentations.Open($InputFile, -1, 0, 0)
  $pages = @()
  $sw = [double]$doc.PageSetup.SlideWidth
  $sh = [double]$doc.PageSetup.SlideHeight
  if ($sw -le 0 -or $sh -le 0) { throw 'Invalid slide dimensions' }
  $scale = 1600 / [Math]::Max($sw,$sh)
  foreach ($slide in $doc.Slides) {
    $n = [int]$slide.SlideIndex
    if ($n -gt $MaxPages) { break }
    $txt = (Read-ShapeText $slide.Shapes) -join "`n"
    $title = ''
    try { if ($slide.Shapes.HasTitle -eq -1) { $title = [string]$slide.Shapes.Title.TextFrame.TextRange.Text } } catch {}
    $slide.Export((Join-Path $OutputDir ('page-'+$n+'.png')), 'PNG', [int]($sw*$scale), [int]($sh*$scale))
    $pages += [ordered]@{n=$n;title=$title;text=$txt}
  }
  $record = [ordered]@{total=[int]$doc.Slides.Count;pages=$pages}
  [System.IO.File]::WriteAllText((Join-Path $OutputDir 'powerpoint.json'),($record | ConvertTo-Json -Depth 5 -Compress),[System.Text.UTF8Encoding]::new($false))
} finally {
  if ($doc) { $doc.Close(); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($doc) }
  if ($app) {
    if ($null -ne $storedSecurity) { $app.AutomationSecurity = $storedSecurity }
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($app)
  }
}


$ErrorActionPreference = "Stop"

Write-Host "`n[1/5] Installing dependencies..."
python -m pip install -r requirements.txt

Write-Host "`n[2/5] Checking dependency conflicts..."
python -m pip check

Write-Host "`n[3/5] Checking Python syntax..."
python -m compileall -q .

Write-Host "`n[4/5] Testing LangGraph imports..."
python -c "from ai.graph.graph import builder; print('Graph OK')"

Write-Host "`n[5/5] Testing FastAPI imports..."
python -c "from main import app; print('FastAPI OK')"

Write-Host "`nAll deployment checks passed!" -ForegroundColor Green

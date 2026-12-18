#!/bin/bash
# run SQL against the Rabe3 Supabase project
sql=$(cat)
jq -n --arg q "$sql" '{query:$q}' | curl -s -X POST "https://api.supabase.com/v1/projects/owyvipzovxaydvnadmsx/database/query" \
  -H "Authorization: Bearer $(cat ~/.rabe3/sb.token)" -H "Content-Type: application/json" -d @-

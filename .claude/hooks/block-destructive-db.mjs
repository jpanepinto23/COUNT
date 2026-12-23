// Claude Code PreToolUse hook: stops destructive database commands before they run.
// Exit 2 blocks the call and shows Claude the message on stderr. Exit 0 allows it.
// This is a guard against mistakes, not a security boundary: it matches text, so
// SQL hidden inside a script file is not seen.
import { readFileSync } from 'node:fs'

function block(what) {
  console.error(
    `Blocked: ${what}. COUNT has real users, so this never runs from Claude. ` +
      'Do not work around it. Give Joe the SQL and let him run it himself.',
  )
  process.exit(2)
}

let call
try {
  call = JSON.parse(readFileSync(0, 'utf8'))
} catch {
  block('could not read the command to check it')
}

const tool = call.tool_name ?? ''
const input = call.tool_input ?? {}

const SQL_RULES = [
  [/\bdelete\s+from\b/i, 'DELETE FROM'],
  [/\btruncate\s+(table\s+)?["\w]/i, 'TRUNCATE'],
  [/\bdrop\s+(table|schema|database|column|owned)\b/i, 'DROP'],
  [/\balter\s+table\b[^;]*\bdrop\s+(?!constraint\b|default\b|not\b|identity\b|expression\b)["\w]/i, 'ALTER TABLE ... DROP'],
]

function checkSql(raw) {
  const sql = raw.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ')
  for (const [pattern, name] of SQL_RULES) if (pattern.test(sql)) block(name)
  for (const statement of sql.split(';')) {
    if (/\bupdate\s+(only\s+)?[\w."]+(\s+(as\s+)?\w+)?\s+set\b/i.test(statement) && !/\bwhere\b/i.test(statement)) {
      block('UPDATE with no WHERE')
    }
  }
}

if (tool === 'Bash') {
  const command = String(input.command ?? '')
  if (/\bsupabase\b[^;&|\n]*\bdb\s+reset\b/i.test(command)) block('supabase db reset')
  if (/\bsupabase\b[^;&|\n]*\b(projects|branches)\s+delete\b/i.test(command)) block('supabase delete')
  if (/\b(dropdb|psql)\b|\bsupabase\b[^;&|\n]*\bdb\s+(query|execute)\b|api\.supabase\.com/i.test(command)) {
    if (/\bdropdb\b/i.test(command)) block('dropdb')
    // Keep "--" flags intact: only strip SQL comments that start a line or follow a space.
    checkSql(command.replace(/--(?=\w)/g, ''))
  }
} else {
  if (/__(delete_project|delete_branch|reset_branch)$/.test(tool)) block(tool.split('__').pop())
  checkSql([input.query, input.sql].filter((v) => typeof v === 'string').join(';\n'))
}
